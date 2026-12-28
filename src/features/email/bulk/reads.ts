import { sql } from "drizzle-orm";
import {
  EMAIL_BULK_LIST_LIMIT,
  type EmailBulkCampaignStatus,
  type EmailBulkRecipientStatus,
} from "@/constants/emailBulk";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import type { EmailBulkExcluded } from "@/db/schema/emailBulk";
import type { AuthUser } from "@/features/permissions/types";
import { err, ok, type Result } from "@/types/result";
import { mailboxAccessPredicate } from "../mailboxAccess";
import { visiblePersonIds } from "./audience";

export interface BulkSettings {
  intervalMinSeconds: number;
  intervalMaxSeconds: number;
  dailyLimit: number;
  windowStartHour: number;
  windowEndHour: number;
}

export interface BulkCounts {
  pending: number;
  sent: number;
  failed: number;
  skipped: number;
}

export interface BulkSummary extends BulkSettings, BulkCounts {
  id: string;
  accountId: string;
  mailbox: string;
  name: string;
  subject: string;
  status: EmailBulkCampaignStatus;
  excluded: EmailBulkExcluded;
  nextSendAt: string | null;
  lastNote: string | null;
  createdAt: string;
}

export interface BulkRecipientView {
  id: string;
  personId: string;
  name: string;
  email: string;
  status: EmailBulkRecipientStatus;
  error: string | null;
  sentAt: string | null;
}

export interface BulkDetail extends BulkSummary {
  recipients: BulkRecipientView[];
}

export const notFound = (): AppError =>
  new AppError(ERROR_IDS.EMAIL_BULK_NOT_FOUND, "Lote não encontrado.", {});

interface CampaignRow {
  id: string;
  account_id: string;
  mailbox: string;
  name: string;
  subject: string;
  status: EmailBulkCampaignStatus;
  interval_min_seconds: number;
  interval_max_seconds: number;
  daily_limit: number;
  window_start_hour: number;
  window_end_hour: number;
  excluded: EmailBulkExcluded;
  next_send_at: Date | string | null;
  last_note: string | null;
  created_at: Date | string;
  pending: string;
  sent: string;
  failed: string;
  skipped: string;
}

const iso = (value: Date | string): string => new Date(value).toISOString();

function toSummary(row: CampaignRow): BulkSummary {
  return {
    id: row.id,
    accountId: row.account_id,
    mailbox: row.mailbox,
    name: row.name,
    subject: row.subject,
    status: row.status,
    intervalMinSeconds: row.interval_min_seconds,
    intervalMaxSeconds: row.interval_max_seconds,
    dailyLimit: row.daily_limit,
    windowStartHour: row.window_start_hour,
    windowEndHour: row.window_end_hour,
    excluded: row.excluded,
    nextSendAt: row.next_send_at === null ? null : iso(row.next_send_at),
    lastNote: row.last_note,
    createdAt: iso(row.created_at),
    pending: Number(row.pending),
    sent: Number(row.sent),
    failed: Number(row.failed),
    skipped: Number(row.skipped),
  };
}

function campaignSelect(actorId: string) {
  return sql`SELECT c.id, c.account_id, COALESCE(a.display_name, a.email_address) AS mailbox,
      c.name, c.subject, c.status, c.interval_min_seconds, c.interval_max_seconds, c.daily_limit,
      c.window_start_hour, c.window_end_hour, c.excluded, c.next_send_at, c.last_note, c.created_at,
      count(*) FILTER (WHERE r.status IN ('pending', 'sending')) AS pending,
      count(*) FILTER (WHERE r.status = 'sent') AS sent,
      count(*) FILTER (WHERE r.status = 'failed') AS failed,
      count(*) FILTER (WHERE r.status = 'skipped') AS skipped
    FROM email_bulk_campaigns c
    JOIN email_accounts a ON a.id = c.account_id
    LEFT JOIN email_bulk_recipients r ON r.campaign_id = c.id
    WHERE ${mailboxAccessPredicate(actorId)}`;
}

export async function listBulkCampaigns(
  db: Db,
  actorId: string,
  signal: AbortSignal,
): Promise<BulkSummary[]> {
  const rows = await db.execute(sql`${campaignSelect(actorId)}
    GROUP BY c.id, a.id ORDER BY c.created_at DESC LIMIT ${EMAIL_BULK_LIST_LIMIT}`);
  signal.throwIfAborted();
  return (rows.rows as unknown as CampaignRow[]).map(toSummary);
}

export async function findSummary(
  db: Db,
  actorId: string,
  campaignId: string,
  signal: AbortSignal,
): Promise<BulkSummary | null> {
  const rows = await db.execute(sql`${campaignSelect(actorId)}
    AND c.id = ${campaignId}::uuid GROUP BY c.id, a.id`);
  signal.throwIfAborted();
  const row = rows.rows[0] as unknown as CampaignRow | undefined;
  return row === undefined ? null : toSummary(row);
}

export async function getBulkCampaign(
  db: Db,
  actor: AuthUser,
  campaignId: string,
  signal: AbortSignal,
): Promise<Result<BulkDetail, AppError>> {
  const summary = await findSummary(db, actor.id, campaignId, signal);
  if (summary === null) return err(notFound());
  const rows = await db.execute(sql`SELECT id, person_id AS "personId", name, email, status, error,
      sent_at AS "sentAt" FROM email_bulk_recipients
    WHERE campaign_id = ${campaignId}::uuid ORDER BY position`);
  signal.throwIfAborted();
  const all = rows.rows as unknown as BulkRecipientView[];
  const visible = await visiblePersonIds(
    db,
    actor,
    all.map((r) => r.personId),
    signal,
  );
  const recipients = all
    .filter((row) => visible.has(row.personId))
    .map((row) => ({ ...row, sentAt: row.sentAt === null ? null : iso(row.sentAt) }));
  return ok({ ...summary, recipients });
}
