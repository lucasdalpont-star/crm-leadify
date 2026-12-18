import { type SQL, sql } from "drizzle-orm";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import { PERMISSION_FLAGS } from "@/constants/permissionFlags";
import type { Db } from "@/db/client";
import type { PermSetUser } from "@/features/permissions/effective";
import { err, ok, type Result } from "@/types/result";

export const memberOf = (actorId: string, accountColumn: SQL): SQL =>
  sql`EXISTS (SELECT 1 FROM whatsapp_account_members m
    WHERE m.account_id = ${accountColumn} AND m.user_id = ${actorId}::uuid)`;

export const whatsAppAccountNotFound = (context: Record<string, unknown> = {}): AppError =>
  new AppError(ERROR_IDS.WA_ACCOUNT_NOT_FOUND, "WhatsApp account not found", context);

export const whatsAppInputInvalid = (
  message: string,
  context: Record<string, unknown> = {},
): AppError => new AppError(ERROR_IDS.WA_INPUT_INVALID, message, context);

export const whatsAppDisabled = (): AppError =>
  new AppError(ERROR_IDS.WA_DISABLED, "WhatsApp is not configured", {});

export function canManageWhatsApp(actor: PermSetUser): boolean {
  return actor.type === "admin" || actor.flags.has(PERMISSION_FLAGS.MANAGE);
}

export function requireManage(actor: PermSetUser): Result<void, AppError> {
  return canManageWhatsApp(actor)
    ? ok(undefined)
    : err(new AppError(ERROR_IDS.WA_ADMIN_REQUIRED, "WhatsApp administration requires manage", {}));
}

export async function isWhatsAppMember(
  db: Db,
  args: { actorId: string; accountId: string },
  signal: AbortSignal,
): Promise<boolean> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT 1 FROM whatsapp_account_members
    WHERE account_id = ${args.accountId}::uuid AND user_id = ${args.actorId}::uuid`);
  signal.throwIfAborted();
  return rows.rows.length > 0;
}

export async function accountIdOfConversation(
  db: Db,
  args: { actorId: string; conversationId: string },
  signal: AbortSignal,
): Promise<string | null> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT c.account_id FROM whatsapp_conversations c
    WHERE c.id = ${args.conversationId}::uuid AND ${memberOf(args.actorId, sql`c.account_id`)}`);
  signal.throwIfAborted();
  const row = rows.rows[0] as { account_id: string } | undefined;
  return row?.account_id ?? null;
}
