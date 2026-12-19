import { sql } from "drizzle-orm";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import {
  WHATSAPP_BULK_CANCELED_NOTE,
  WHATSAPP_BULK_FAILURE_PREVIEW,
  WHATSAPP_BULK_OPTOUT_NOTE,
  type WhatsAppBulkCampaignStatus,
  type WhatsAppBulkRecipientStatus,
} from "@/constants/whatsappBulk";
import type { Db } from "@/db/client";
import { whatsappBulkCampaigns, whatsappBulkRecipients } from "@/db/schema";
import { err, ok, type Result } from "@/types/result";
import { memberOf, whatsAppAccountNotFound } from "../access";
import { phoneKey } from "../phone";
import type { PreparedRecipient } from "./prepare";

export interface CampaignSettings {
  intervalMinSeconds: number;
  intervalMaxSeconds: number;
  dailyLimit: number;
  windowStartHour: number;
  windowEndHour: number;
}

export interface CampaignCounts {
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
}

export interface CampaignSummary extends CampaignSettings, CampaignCounts {
  id: string;
  accountId: string;
  accountName: string;
  name: string;
  messageTemplate: string;
  status: WhatsAppBulkCampaignStatus;
  invalidCount: number;
  duplicateCount: number;
  nextSendAt: string | null;
  lastNote: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface CampaignProblem {
  phone: string;
  name: string | null;
  status: WhatsAppBulkRecipientStatus;
  error: string | null;
}

export interface CampaignDetail extends CampaignSummary {
  problems: CampaignProblem[];
}

export type CampaignAction = "start" | "pause" | "resume" | "cancel";

const INSERT_CHUNK = 500;

export const bulkInvalid = (message: string): AppError =>
  new AppError(ERROR_IDS.WA_BULK_INVALID, message, {});
export const bulkState = (message: string): AppError =>
  new AppError(ERROR_IDS.WA_BULK_STATE, message, {});

export async function loadOptedOutKeys(
  db: Db,
  keys: string[],
  signal: AbortSignal,
): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const found = new Set<string>();
  for (let i = 0; i < keys.length; i += INSERT_CHUNK) {
    const chunk = keys.slice(i, i + INSERT_CHUNK);
    const rows = await db.execute(
      sql`SELECT phone_key FROM whatsapp_optouts WHERE phone_key IN (${sql.join(
        chunk.map((k) => sql`${k}`),
        sql`, `,
      )})`,
    );
    signal.throwIfAborted();
    for (const row of rows.rows as { phone_key: string }[]) found.add(row.phone_key);
  }
  return found;
}

export async function registerOptOut(db: Db, rawPhone: string, signal: AbortSignal): Promise<void> {
  const key = phoneKey(rawPhone);
  if (key === null) return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO whatsapp_optouts (phone_key, phone)
      VALUES (${key}, ${rawPhone}) ON CONFLICT (phone_key) DO NOTHING`);
    await tx.execute(sql`UPDATE whatsapp_bulk_recipients SET status = 'skipped',
        error = ${WHATSAPP_BULK_OPTOUT_NOTE}
      WHERE phone_key = ${key} AND status = 'pending'`);
  });
  signal.throwIfAborted();
}

export async function createCampaign(
  db: Db,
  args: {
    actorId: string;
    accountId: string;
    name: string;
    messageTemplate: string;
    settings: CampaignSettings;
    recipients: PreparedRecipient[];
    invalidCount: number;
    duplicateCount: number;
  },
  signal: AbortSignal,
): Promise<Result<{ id: string }, AppError>> {
  const member = await db.execute(sql`SELECT 1 FROM whatsapp_accounts a
    WHERE a.id = ${args.accountId}::uuid AND ${memberOf(args.actorId, sql`a.id`)}`);
  signal.throwIfAborted();
  if (member.rows.length === 0) return err(whatsAppAccountNotFound({ accountId: args.accountId }));
  const id = await db.transaction(async (tx) => {
    const [campaign] = await tx
      .insert(whatsappBulkCampaigns)
      .values({
        accountId: args.accountId,
        createdByUserId: args.actorId,
        name: args.name,
        messageTemplate: args.messageTemplate,
        invalidCount: args.invalidCount,
        duplicateCount: args.duplicateCount,
        ...args.settings,
      })
      .returning({ id: whatsappBulkCampaigns.id });
    const campaignId = (campaign as { id: string }).id;
    for (let i = 0; i < args.recipients.length; i += INSERT_CHUNK) {
      await tx.insert(whatsappBulkRecipients).values(
        args.recipients.slice(i, i + INSERT_CHUNK).map((r, offset) => ({
          campaignId,
          position: i + offset,
          phone: r.phone,
          phoneKey: r.phoneKey,
          name: r.name === "" ? null : r.name,
          variables: r.variables,
          status: r.optedOut ? ("skipped" as const) : ("pending" as const),
          error: r.optedOut ? WHATSAPP_BULK_OPTOUT_NOTE : null,
        })),
      );
    }
    return campaignId;
  });
  signal.throwIfAborted();
  return ok({ id });
}

interface CampaignRow {
  id: string;
  account_id: string;
  account_name: string;
  name: string;
  message_template: string;
  status: WhatsAppBulkCampaignStatus;
  interval_min_seconds: number;
  interval_max_seconds: number;
  daily_limit: number;
  window_start_hour: number;
  window_end_hour: number;
  invalid_count: number;
  duplicate_count: number;
  next_send_at: Date | string | null;
  last_note: string | null;
  started_at: Date | string | null;
  finished_at: Date | string | null;
  created_at: Date | string;
  pending: string;
  sent: string;
  failed: string;
  skipped: string;
}

const iso = (value: Date | string | null): string | null =>
  value === null ? null : new Date(value).toISOString();

function toSummary(row: CampaignRow): CampaignSummary {
  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name,
    name: row.name,
    messageTemplate: row.message_template,
    status: row.status,
    intervalMinSeconds: row.interval_min_seconds,
    intervalMaxSeconds: row.interval_max_seconds,
    dailyLimit: row.daily_limit,
    windowStartHour: row.window_start_hour,
    windowEndHour: row.window_end_hour,
    invalidCount: row.invalid_count,
    duplicateCount: row.duplicate_count,
    nextSendAt: iso(row.next_send_at),
    lastNote: row.last_note,
    startedAt: iso(row.started_at),
    finishedAt: iso(row.finished_at),
    createdAt: iso(row.created_at) ?? "",
    pending: Number(row.pending),
    sent: Number(row.sent),
    failed: Number(row.failed),
    skipped: Number(row.skipped),
  };
}

function campaignSelect(actorId: string) {
  return sql`SELECT c.id, c.account_id, a.display_name AS account_name, c.name, c.message_template,
      c.status, c.interval_min_seconds, c.interval_max_seconds, c.daily_limit,
      c.window_start_hour, c.window_end_hour, c.invalid_count, c.duplicate_count, c.next_send_at,
      c.last_note, c.started_at, c.finished_at, c.created_at,
      count(*) FILTER (WHERE r.status = 'pending') AS pending,
      count(*) FILTER (WHERE r.status = 'sent') AS sent,
      count(*) FILTER (WHERE r.status = 'failed') AS failed,
      count(*) FILTER (WHERE r.status = 'skipped') AS skipped
    FROM whatsapp_bulk_campaigns c
    JOIN whatsapp_accounts a ON a.id = c.account_id
    LEFT JOIN whatsapp_bulk_recipients r ON r.campaign_id = c.id
    WHERE ${memberOf(actorId, sql`c.account_id`)}`;
}

export async function listCampaigns(
  db: Db,
  actorId: string,
  signal: AbortSignal,
): Promise<CampaignSummary[]> {
  const rows = await db.execute(sql`${campaignSelect(actorId)}
    GROUP BY c.id, a.display_name ORDER BY c.created_at DESC LIMIT 200`);
  signal.throwIfAborted();
  return (rows.rows as unknown as CampaignRow[]).map(toSummary);
}

export async function getCampaign(
  db: Db,
  args: { actorId: string; campaignId: string },
  signal: AbortSignal,
): Promise<Result<CampaignDetail, AppError>> {
  const rows = await db.execute(sql`${campaignSelect(args.actorId)}
    AND c.id = ${args.campaignId}::uuid GROUP BY c.id, a.display_name`);
  signal.throwIfAborted();
  const row = rows.rows[0] as unknown as CampaignRow | undefined;
  if (row === undefined) return err(whatsAppAccountNotFound({ campaignId: args.campaignId }));
  const problems = await db.execute(sql`SELECT phone, name, status, error
    FROM whatsapp_bulk_recipients
    WHERE campaign_id = ${args.campaignId}::uuid AND status IN ('failed', 'skipped')
    ORDER BY position LIMIT ${WHATSAPP_BULK_FAILURE_PREVIEW}`);
  signal.throwIfAborted();
  return ok({ ...toSummary(row), problems: problems.rows as unknown as CampaignProblem[] });
}

const TRANSITIONS: Record<
  CampaignAction,
  { from: WhatsAppBulkCampaignStatus[]; to: WhatsAppBulkCampaignStatus }
> = {
  start: { from: ["draft"], to: "sending" },
  pause: { from: ["sending"], to: "paused" },
  resume: { from: ["paused"], to: "sending" },
  cancel: { from: ["draft", "sending", "paused"], to: "canceled" },
};

export async function changeCampaignState(
  db: Db,
  args: { actorId: string; campaignId: string; action: CampaignAction },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const found = await getCampaign(db, args, signal);
  if (!found.ok) return found;
  const rule = TRANSITIONS[args.action];
  const campaign = found.value;
  if (!rule.from.includes(campaign.status))
    return err(bulkState("A campanha não está em um estado que permita esta ação."));
  if ((args.action === "start" || args.action === "resume") && campaign.pending === 0)
    return err(bulkState("Não há destinatários pendentes nesta campanha."));
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE whatsapp_bulk_campaigns SET status = ${rule.to}::whatsapp_bulk_campaign_status,
        started_at = CASE WHEN ${args.action} = 'start' THEN now() ELSE started_at END,
        next_send_at = CASE WHEN ${rule.to} = 'sending' THEN now() ELSE next_send_at END,
        finished_at = CASE WHEN ${rule.to} = 'canceled' THEN now() ELSE finished_at END,
        consecutive_failures = 0, last_note = NULL, updated_at = now()
      WHERE id = ${args.campaignId}::uuid AND status IN (${sql.join(
        rule.from.map((status) => sql`${status}::whatsapp_bulk_campaign_status`),
        sql`, `,
      )})`);
    if (args.action === "cancel")
      await tx.execute(sql`UPDATE whatsapp_bulk_recipients SET status = 'skipped',
          error = ${WHATSAPP_BULK_CANCELED_NOTE}
        WHERE campaign_id = ${args.campaignId}::uuid AND status = 'pending'`);
  });
  signal.throwIfAborted();
  return ok(undefined);
}
