import { sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import type { WhatsAppAccountStatus } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { err, ok, type Result } from "@/types/result";
import { whatsAppAccountNotFound } from "./access";
import { isoUtc } from "./sqlTime";
import type { WhatsAppAdminAccount } from "./types";

interface AdminSqlRow {
  id: string;
  display_name: string;
  phone: string | null;
  status: WhatsAppAccountStatus;
  last_error: string | null;
  last_event_at: string | null;
  created_at: string;
  members: string[];
  default_pipeline_id: string | null;
  default_stage_id: string | null;
  default_owner_user_id: string | null;
}

export interface AdminAccountRecord extends WhatsAppAdminAccount {
  instanceName: string;
}

const adminColumns = sql`a.id, a.display_name, a.phone, a.status, a.last_error,
  ${isoUtc(sql`a.last_event_at`)} AS last_event_at, ${isoUtc(sql`a.created_at`)} AS created_at,
  ARRAY(SELECT m.user_id FROM whatsapp_account_members m WHERE m.account_id = a.id
    ORDER BY m.user_id) AS members,
  a.default_pipeline_id, a.default_stage_id, a.default_owner_user_id, a.instance_name`;

function toAdmin(r: AdminSqlRow & { instance_name: string }): AdminAccountRecord {
  return {
    id: r.id,
    displayName: r.display_name,
    phone: r.phone,
    status: r.status,
    lastError: r.last_error,
    lastEventAt: r.last_event_at,
    createdAt: r.created_at,
    memberUserIds: r.members,
    defaultPipelineId: r.default_pipeline_id,
    defaultStageId: r.default_stage_id,
    defaultOwnerUserId: r.default_owner_user_id,
    instanceName: r.instance_name,
  };
}

export function publicAdminAccount(record: AdminAccountRecord): WhatsAppAdminAccount {
  return {
    id: record.id,
    displayName: record.displayName,
    phone: record.phone,
    status: record.status,
    lastError: record.lastError,
    lastEventAt: record.lastEventAt,
    createdAt: record.createdAt,
    memberUserIds: record.memberUserIds,
    defaultPipelineId: record.defaultPipelineId,
    defaultStageId: record.defaultStageId,
    defaultOwnerUserId: record.defaultOwnerUserId,
  };
}

export async function listAdminAccounts(
  db: Db,
  signal: AbortSignal,
): Promise<AdminAccountRecord[]> {
  signal.throwIfAborted();
  const rows = await db.execute(
    sql`SELECT ${adminColumns} FROM whatsapp_accounts a ORDER BY lower(a.display_name), a.id`,
  );
  signal.throwIfAborted();
  return (rows.rows as unknown as (AdminSqlRow & { instance_name: string })[]).map(toAdmin);
}

export async function getAdminAccount(
  db: Db,
  accountId: string,
  signal: AbortSignal,
): Promise<Result<AdminAccountRecord, AppError>> {
  signal.throwIfAborted();
  const rows = await db.execute(
    sql`SELECT ${adminColumns} FROM whatsapp_accounts a WHERE a.id = ${accountId}::uuid`,
  );
  signal.throwIfAborted();
  const row = rows.rows[0] as unknown as (AdminSqlRow & { instance_name: string }) | undefined;
  return row === undefined ? err(whatsAppAccountNotFound({ accountId })) : ok(toAdmin(row));
}
