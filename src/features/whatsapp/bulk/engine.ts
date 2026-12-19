import { sql } from "drizzle-orm";
import {
  WHATSAPP_BULK_MAX_CONSECUTIVE_FAILURES,
  WHATSAPP_BULK_OPTOUT_NOTE,
  WHATSAPP_BULK_TIMEZONE,
} from "@/constants/whatsappBulk";
import type { Db } from "@/db/client";
import { autoLinkConversation } from "../linking";
import { jidFromPhone, phoneMatchTail, samePhone } from "../phone";
import { type SendDeps, sendWhatsAppMessage } from "../send";
import { decideSend, randomIntervalMs } from "./schedule";
import { renderTemplate } from "./template";

export interface EngineDeps {
  send: SendDeps;
  now: () => Date;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  random: () => number;
}

interface DueCampaign {
  id: string;
  account_id: string;
  created_by_user_id: string;
  message_template: string;
  interval_min_seconds: number;
  interval_max_seconds: number;
  daily_limit: number;
  window_start_hour: number;
  window_end_hour: number;
  consecutive_failures: number;
  due: boolean;
  next_send_at: Date | string | null;
}

interface RecipientRow {
  id: string;
  phone: string;
  phone_key: string;
  name: string | null;
  variables: Record<string, string>;
}

const INTERRUPTED_NOTE = "Envio interrompido antes da confirmação. Confira a conversa.";
const WAITING_NOTE = "Aguardando horário permitido ou limite diário.";
const DISCONNECTED_NOTE = "Pausada: número desconectado ou sem acesso.";
const FAILURES_NOTE = "Pausada automaticamente após falhas seguidas. Verifique o número.";

async function activeCampaigns(db: Db, now: Date, signal: AbortSignal): Promise<DueCampaign[]> {
  const rows = await db.execute(sql`SELECT DISTINCT ON (c.account_id)
      c.id, c.account_id, c.created_by_user_id, c.message_template, c.interval_min_seconds,
      c.interval_max_seconds, c.daily_limit, c.window_start_hour, c.window_end_hour,
      c.consecutive_failures, c.next_send_at,
      (c.next_send_at IS NULL OR c.next_send_at <= ${now.toISOString()}::timestamptz) AS due
    FROM whatsapp_bulk_campaigns c WHERE c.status = 'sending'
    ORDER BY c.account_id, c.started_at, c.id`);
  signal.throwIfAborted();
  return rows.rows as unknown as DueCampaign[];
}

async function sentToday(db: Db, accountId: string, now: Date, signal: AbortSignal) {
  const rows = await db.execute(sql`SELECT count(*)::int AS total
    FROM whatsapp_bulk_recipients r JOIN whatsapp_bulk_campaigns c ON c.id = r.campaign_id
    WHERE c.account_id = ${accountId}::uuid AND r.status = 'sent'
      AND r.sent_at >= (date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE ${WHATSAPP_BULK_TIMEZONE})
        AT TIME ZONE ${WHATSAPP_BULK_TIMEZONE})`);
  signal.throwIfAborted();
  return (rows.rows[0] as { total: number }).total;
}

async function setNextSend(
  db: Db,
  campaignId: string,
  at: Date,
  note: string | null,
): Promise<void> {
  await db.execute(sql`UPDATE whatsapp_bulk_campaigns SET next_send_at = ${at.toISOString()}::timestamptz,
      last_note = ${note}, updated_at = now() WHERE id = ${campaignId}::uuid AND status = 'sending'`);
}

async function finishCampaign(
  db: Db,
  campaignId: string,
  status: "completed" | "paused",
  note: string | null,
): Promise<void> {
  await db.execute(sql`UPDATE whatsapp_bulk_campaigns SET status = ${status}::whatsapp_bulk_campaign_status,
      last_note = ${note}, updated_at = now(),
      finished_at = CASE WHEN ${status} = 'completed' THEN now() ELSE finished_at END
    WHERE id = ${campaignId}::uuid AND status = 'sending'`);
}

async function claimRecipient(
  db: Db,
  campaignId: string,
  signal: AbortSignal,
): Promise<RecipientRow | null> {
  const rows = await db.execute(sql`UPDATE whatsapp_bulk_recipients SET status = 'failed',
      error = ${INTERRUPTED_NOTE}
    WHERE id = (SELECT id FROM whatsapp_bulk_recipients
      WHERE campaign_id = ${campaignId}::uuid AND status = 'pending'
      ORDER BY position LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING id, phone, phone_key, name, variables`);
  signal.throwIfAborted();
  return (rows.rows[0] as unknown as RecipientRow | undefined) ?? null;
}

async function isOptedOut(db: Db, key: string, signal: AbortSignal): Promise<boolean> {
  const rows = await db.execute(sql`SELECT 1 FROM whatsapp_optouts WHERE phone_key = ${key}`);
  signal.throwIfAborted();
  return rows.rows.length > 0;
}

async function ensureConversation(
  db: Db,
  args: { accountId: string; phone: string; name: string | null },
  signal: AbortSignal,
): Promise<string> {
  const tail = phoneMatchTail(args.phone);
  const candidates = await db.execute(sql`SELECT id, contact_phone FROM whatsapp_conversations
    WHERE account_id = ${args.accountId}::uuid AND is_group = false AND contact_phone IS NOT NULL
      AND right(regexp_replace(contact_phone, '[^0-9]', '', 'g'), 8) = ${tail ?? ""}`);
  signal.throwIfAborted();
  const found = (candidates.rows as { id: string; contact_phone: string }[]).find((row) =>
    samePhone(row.contact_phone, args.phone),
  );
  if (found !== undefined) return found.id;
  const created = await db.execute(sql`INSERT INTO whatsapp_conversations
      (account_id, remote_jid, is_group, contact_phone, contact_name)
    VALUES (${args.accountId}::uuid, ${jidFromPhone(args.phone)}, false, ${args.phone}, ${args.name})
    ON CONFLICT (account_id, remote_jid) DO UPDATE SET updated_at = now()
    RETURNING id, person_id`);
  signal.throwIfAborted();
  const row = created.rows[0] as { id: string; person_id: string | null };
  if (row.person_id === null) await tryAutoLink(db, row.id, signal);
  return row.id;
}

async function tryAutoLink(db: Db, conversationId: string, signal: AbortSignal): Promise<void> {
  try {
    await autoLinkConversation(db, conversationId, signal);
  } catch (e) {
    signal.throwIfAborted();
    console.error("[whatsapp/bulk] auto link failed:", e instanceof Error ? e.name : "unknown");
  }
}

async function markRecipient(
  db: Db,
  id: string,
  at: Date,
  result: {
    status: "sent" | "failed" | "skipped" | "pending";
    error: string | null;
    messageId?: string;
  },
): Promise<void> {
  await db.execute(sql`UPDATE whatsapp_bulk_recipients SET status = ${result.status}::whatsapp_bulk_recipient_status,
      error = ${result.error}, message_id = ${result.messageId ?? null}::uuid,
      sent_at = CASE WHEN ${result.status} = 'sent' THEN ${at.toISOString()}::timestamptz ELSE NULL END
    WHERE id = ${id}::uuid`);
}

async function recordOutcome(db: Db, campaign: DueCampaign, success: boolean): Promise<number> {
  const rows = await db.execute(sql`UPDATE whatsapp_bulk_campaigns SET
      consecutive_failures = CASE WHEN ${success} THEN 0 ELSE consecutive_failures + 1 END
    WHERE id = ${campaign.id}::uuid RETURNING consecutive_failures`);
  return (rows.rows[0] as { consecutive_failures: number }).consecutive_failures;
}

async function deliver(
  deps: EngineDeps,
  campaign: DueCampaign,
  recipient: RecipientRow,
  signal: AbortSignal,
): Promise<void> {
  const { db } = deps.send;
  const conversationId = await ensureConversation(
    db,
    { accountId: campaign.account_id, phone: recipient.phone, name: recipient.name },
    signal,
  );
  const text = renderTemplate(campaign.message_template, recipient.variables);
  const sent = await sendWhatsAppMessage(
    deps.send,
    { id: campaign.created_by_user_id },
    { conversationId, kind: "text", text, quotedMessageId: null, file: null },
    signal,
  );
  if (!sent.ok) {
    await markRecipient(db, recipient.id, deps.now(), { status: "pending", error: null });
    await finishCampaign(db, campaign.id, "paused", DISCONNECTED_NOTE);
    return;
  }
  const success = sent.value.status === "sent";
  await markRecipient(db, recipient.id, deps.now(), {
    status: success ? "sent" : "failed",
    error: success ? null : (sent.value.error ?? "Falha no envio"),
    messageId: sent.value.messageId,
  });
  const failures = await recordOutcome(db, campaign, success);
  if (failures >= WHATSAPP_BULK_MAX_CONSECUTIVE_FAILURES)
    await finishCampaign(db, campaign.id, "paused", FAILURES_NOTE);
}

async function remainingPending(db: Db, campaignId: string): Promise<number> {
  const rows = await db.execute(sql`SELECT count(*)::int AS total FROM whatsapp_bulk_recipients
    WHERE campaign_id = ${campaignId}::uuid AND status = 'pending'`);
  return (rows.rows[0] as { total: number }).total;
}

async function processCampaign(
  deps: EngineDeps,
  campaign: DueCampaign,
  signal: AbortSignal,
): Promise<void> {
  const { db } = deps.send;
  const now = deps.now();
  const decision = decideSend({
    now,
    window: { startHour: campaign.window_start_hour, endHour: campaign.window_end_hour },
    sentToday: await sentToday(db, campaign.account_id, now, signal),
    dailyLimit: campaign.daily_limit,
  });
  if (decision.kind === "wait") return setNextSend(db, campaign.id, decision.until, WAITING_NOTE);
  const recipient = await claimRecipient(db, campaign.id, signal);
  if (recipient === null) return finishCampaign(db, campaign.id, "completed", null);
  if (await isOptedOut(db, recipient.phone_key, signal)) {
    await markRecipient(db, recipient.id, deps.now(), {
      status: "skipped",
      error: WHATSAPP_BULK_OPTOUT_NOTE,
    });
    return setNextSend(db, campaign.id, now, null);
  }
  await deliver(deps, campaign, recipient, signal);
  const wait = randomIntervalMs(
    campaign.interval_min_seconds,
    campaign.interval_max_seconds,
    deps.random,
  );
  await setNextSend(db, campaign.id, new Date(deps.now().getTime() + wait), null);
  if ((await remainingPending(db, campaign.id)) === 0)
    await finishCampaign(db, campaign.id, "completed", null);
}

function earliestWake(campaigns: DueCampaign[], now: Date): Date {
  const times = campaigns.map((c) => (c.next_send_at === null ? now : new Date(c.next_send_at)));
  return times.reduce((min, at) => (at < min ? at : min), times[0] ?? now);
}

async function processDue(deps: EngineDeps, signal: AbortSignal): Promise<void> {
  const campaigns = await activeCampaigns(deps.send.db, deps.now(), signal);
  for (const campaign of campaigns) {
    signal.throwIfAborted();
    if (campaign.due) await processCampaign(deps, campaign, signal);
  }
}

export async function runBulkTick(
  deps: EngineDeps,
  budgetMs: number,
  signal: AbortSignal,
): Promise<void> {
  const deadline = deps.now().getTime() + budgetMs;
  while (deps.now().getTime() < deadline) {
    await processDue(deps, signal);
    const remaining = await activeCampaigns(deps.send.db, deps.now(), signal);
    if (remaining.length === 0) return;
    const wakeAt = earliestWake(remaining, deps.now());
    if (wakeAt.getTime() >= deadline) return;
    await deps.sleep(Math.max(wakeAt.getTime() - deps.now().getTime(), 0), signal);
  }
}
