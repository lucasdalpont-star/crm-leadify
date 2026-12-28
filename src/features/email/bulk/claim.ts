import { sql } from "drizzle-orm";
import {
  EMAIL_BULK_MAX_DAILY_LIMIT,
  EMAIL_BULK_NOTES,
  EMAIL_BULK_STALE_CLAIM_MS,
  EMAIL_BULK_TIMEZONE,
} from "@/constants/emailBulk";
import type { AppError } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import type { StorageClient } from "@/features/files/storage";
import { randomIntervalMs } from "@/features/whatsapp/bulk/schedule";
import type { Result } from "@/types/result";
import type { MailProvider } from "../provider/types";
import { decideBulkSend } from "./schedule";
import { recordSentActivity } from "./sentActivity";

export interface BulkEngineDeps {
  db: Db;
  storage: StorageClient;
  resolveProvider: (
    accountId: string,
    signal: AbortSignal,
  ) => Promise<Result<MailProvider, AppError>>;
  now: () => Date;
  random: () => number;
}

export interface Claimed {
  id: string;
  campaignId: string;
  accountId: string;
  actorId: string;
  templateId: string;
  subject: string;
  bodyHtml: string;
  signatureHtml: string;
  personId: string;
  dealId: string;
  email: string;
  idempotencyKey: string;
  unsubscribeToken: string;
}

interface AttemptState {
  id: string;
  status: string;
  send_started_at: Date | string | null;
  provider_message_id: string | null;
}

export async function attemptFor(
  db: Db,
  accountId: string,
  idempotencyKey: string,
): Promise<AttemptState | undefined> {
  const rows = await db.execute(sql`SELECT id, status, send_started_at, provider_message_id
    FROM email_send_attempts
    WHERE account_id = ${accountId}::uuid AND idempotency_key = ${idempotencyKey}::uuid`);
  return rows.rows[0] as AttemptState | undefined;
}

export async function markSent(
  db: Db,
  recipient: { id: string; accountId: string },
  providerMessageId: string | null,
  now: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx.execute(sql`SELECT id FROM email_messages
      WHERE account_id = ${recipient.accountId}::uuid
        AND provider_message_id = ${providerMessageId}`);
    const messageId = (rows.rows[0] as { id: string } | undefined)?.id ?? null;
    const settled = await tx.execute(sql`UPDATE email_bulk_recipients SET status = 'sent',
        sent_at = ${now.toISOString()}::timestamptz, message_id = ${messageId}::uuid,
        error = ${messageId === null ? EMAIL_BULK_NOTES.noRecord : null}
      WHERE id = ${recipient.id}::uuid AND status <> 'sent' RETURNING id`);
    if (settled.rows.length > 0) await recordSentActivity(tx, recipient.id);
  });
}

export async function markFailed(
  db: Db,
  id: string,
  note: string,
  uncertain: boolean,
): Promise<void> {
  await db.execute(sql`UPDATE email_bulk_recipients SET status = 'failed', error = ${note},
      delivery_uncertain = ${uncertain} WHERE id = ${id}::uuid`);
}

export async function completeIfDone(db: Db, campaignId: string): Promise<void> {
  await db.execute(sql`UPDATE email_bulk_campaigns SET status = 'completed', next_send_at = NULL,
      finished_at = now(), updated_at = now()
    WHERE id = ${campaignId}::uuid AND status = 'sending' AND NOT EXISTS (
      SELECT 1 FROM email_bulk_recipients
      WHERE campaign_id = ${campaignId}::uuid AND status IN ('pending', 'sending'))`);
}

async function recoverStale(db: Db, accountId: string, now: Date): Promise<void> {
  const staleBefore = new Date(now.getTime() - EMAIL_BULK_STALE_CLAIM_MS).toISOString();
  const rows = await db.execute(sql`SELECT r.id, r.idempotency_key AS "idempotencyKey"
    FROM email_bulk_recipients r JOIN email_bulk_campaigns c ON c.id = r.campaign_id
    WHERE c.account_id = ${accountId}::uuid AND r.status = 'sending'
      AND r.claimed_at < ${staleBefore}::timestamptz`);
  for (const row of rows.rows as { id: string; idempotencyKey: string }[]) {
    const attempt = await attemptFor(db, accountId, row.idempotencyKey);
    if (attempt?.status === "sent")
      await markSent(db, { id: row.id, accountId }, attempt.provider_message_id, now);
    else await markFailed(db, row.id, EMAIL_BULK_NOTES.uncertain, true);
  }
}

interface DueRow {
  id: string;
  created_by_user_id: string;
  template_id: string;
  subject: string;
  body_html: string;
  signature_html: string;
  interval_min_seconds: number;
  interval_max_seconds: number;
  window_start_hour: number;
  window_end_hour: number;
  next_send_at: Date | string | null;
}

async function setNextSend(db: Db, campaignId: string, at: Date, note: string | null) {
  await db.execute(sql`UPDATE email_bulk_campaigns SET next_send_at = ${at.toISOString()}::timestamptz,
      last_note = ${note}, updated_at = now() WHERE id = ${campaignId}::uuid`);
}

async function mailboxUsage(db: Db, accountId: string, now: Date) {
  const rows = await db.execute(sql`WITH day AS (
      SELECT date_trunc('day', ${now.toISOString()}::timestamptz AT TIME ZONE ${EMAIL_BULK_TIMEZONE})
        AT TIME ZONE ${EMAIL_BULK_TIMEZONE} AS start
    ), mailbox AS (
      SELECT c.id, c.status, c.daily_limit, r.attempted_at
      FROM email_bulk_campaigns c JOIN email_bulk_recipients r ON r.campaign_id = c.id
      WHERE c.account_id = ${accountId}::uuid
    )
    SELECT count(*) FILTER (WHERE attempted_at >= day.start)::int AS today,
      min(daily_limit) FILTER (WHERE status = 'sending' OR attempted_at >= day.start)::int AS "limit",
      max(attempted_at) AS "last"
    FROM mailbox, day`);
  return rows.rows[0] as { today: number; limit: number | null; last: Date | string | null };
}

export async function claimNext(deps: BulkEngineDeps, accountId: string): Promise<Claimed | null> {
  const now = deps.now();
  return deps.db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`email-bulk:${accountId}`}))`);
    await recoverStale(tx, accountId, now);
    const busy = await tx.execute(sql`SELECT 1 FROM email_bulk_recipients r
      JOIN email_bulk_campaigns c ON c.id = r.campaign_id
      WHERE c.account_id = ${accountId}::uuid AND r.status = 'sending' LIMIT 1`);
    if (busy.rows.length > 0) return null;
    const found = await tx.execute(sql`SELECT id, created_by_user_id, template_id, subject,
        body_html, signature_html, interval_min_seconds, interval_max_seconds, window_start_hour,
        window_end_hour, next_send_at
      FROM email_bulk_campaigns WHERE account_id = ${accountId}::uuid AND status = 'sending'
      ORDER BY started_at, id LIMIT 1 FOR UPDATE`);
    const campaign = found.rows[0] as unknown as DueRow | undefined;
    if (campaign === undefined) return null;
    if (campaign.next_send_at !== null && new Date(campaign.next_send_at) > now) return null;
    const usage = await mailboxUsage(tx, accountId, now);
    const decision = decideBulkSend({
      now,
      window: { startHour: campaign.window_start_hour, endHour: campaign.window_end_hour },
      sentToday: usage.today,
      dailyLimit: Math.min(usage.limit ?? EMAIL_BULK_MAX_DAILY_LIMIT, EMAIL_BULK_MAX_DAILY_LIMIT),
    });
    if (decision.kind === "wait") {
      await setNextSend(tx, campaign.id, decision.until, EMAIL_BULK_NOTES.waiting);
      return null;
    }
    const gapEnds =
      usage.last === null
        ? now
        : new Date(new Date(usage.last).getTime() + campaign.interval_min_seconds * 1000);
    if (gapEnds > now) {
      await setNextSend(tx, campaign.id, gapEnds, null);
      return null;
    }
    const claimed = await tx.execute(sql`UPDATE email_bulk_recipients SET status = 'sending',
        claimed_at = ${now.toISOString()}::timestamptz,
        attempted_at = ${now.toISOString()}::timestamptz
      WHERE id = (SELECT id FROM email_bulk_recipients
        WHERE campaign_id = ${campaign.id}::uuid AND status = 'pending'
        ORDER BY position LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING id, person_id AS "personId", deal_id AS "dealId", email,
        idempotency_key AS "idempotencyKey", unsubscribe_token AS "unsubscribeToken"`);
    const recipient = claimed.rows[0] as
      | Pick<
          Claimed,
          "id" | "personId" | "dealId" | "email" | "idempotencyKey" | "unsubscribeToken"
        >
      | undefined;
    if (recipient === undefined) {
      await completeIfDone(tx, campaign.id);
      return null;
    }
    const wait = randomIntervalMs(
      campaign.interval_min_seconds,
      campaign.interval_max_seconds,
      deps.random,
    );
    await setNextSend(tx, campaign.id, new Date(now.getTime() + wait), null);
    return {
      ...recipient,
      campaignId: campaign.id,
      accountId,
      actorId: campaign.created_by_user_id,
      templateId: campaign.template_id,
      subject: campaign.subject,
      bodyHtml: campaign.body_html,
      signatureHtml: campaign.signature_html,
    };
  });
}
