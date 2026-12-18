import { type SQL, sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { err, ok, type Result } from "@/types/result";
import { memberOf, whatsAppAccountNotFound, whatsAppInputInvalid } from "./access";
import { publishWhatsAppConversationUpdated } from "./events";
import type { EvolutionClient, MessageKeyRef } from "./evolutionClient";

export interface ConversationArgs {
  actorId: string;
  conversationId: string;
}

const MARK_READ_KEY_LIMIT = 20;

export async function updateConversationAsMember(
  db: Db,
  args: ConversationArgs,
  set: SQL,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  signal.throwIfAborted();
  const updated = await db.transaction(async (tx) => {
    const rows = await tx.execute(sql`UPDATE whatsapp_conversations c SET ${set}, updated_at = now()
      WHERE c.id = ${args.conversationId}::uuid AND ${memberOf(args.actorId, sql`c.account_id`)}
      RETURNING c.id`);
    signal.throwIfAborted();
    if (rows.rows.length === 0) return false;
    await publishWhatsAppConversationUpdated(tx, args.conversationId, args.actorId, signal);
    return true;
  });
  signal.throwIfAborted();
  return updated
    ? ok(undefined)
    : err(whatsAppAccountNotFound({ conversationId: args.conversationId }));
}

async function recentInboundKeys(
  db: Db,
  conversationId: string,
  signal: AbortSignal,
): Promise<{ instanceName: string; keys: MessageKeyRef[] } | null> {
  const rows = await db.execute(sql`SELECT a.instance_name, c.remote_jid, m.wa_message_id
    FROM whatsapp_conversations c
    JOIN whatsapp_accounts a ON a.id = c.account_id
    JOIN whatsapp_messages m ON m.conversation_id = c.id AND m.direction = 'inbound'
      AND m.type <> 'reaction'
    WHERE c.id = ${conversationId}::uuid
    ORDER BY m.sent_at DESC, m.id DESC LIMIT ${MARK_READ_KEY_LIMIT}`);
  signal.throwIfAborted();
  const list = rows.rows as { instance_name: string; remote_jid: string; wa_message_id: string }[];
  const first = list[0];
  if (first === undefined) return null;
  return {
    instanceName: first.instance_name,
    keys: list.map((r) => ({ remoteJid: r.remote_jid, fromMe: false, id: r.wa_message_id })),
  };
}

export async function markWhatsAppRead(
  db: Db,
  args: ConversationArgs,
  evo: EvolutionClient | null,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const result = await updateConversationAsMember(db, args, sql`unread_count = 0`, signal);
  if (!result.ok || evo === null) return result;
  const target = await recentInboundKeys(db, args.conversationId, signal);
  if (target !== null) await evo.markRead(target, signal);
  return result;
}

export function markWhatsAppUnread(
  db: Db,
  args: ConversationArgs,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  return updateConversationAsMember(
    db,
    args,
    sql`unread_count = GREATEST(unread_count, 1)`,
    signal,
  );
}

export function archiveWhatsAppConversation(
  db: Db,
  args: ConversationArgs,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  return updateConversationAsMember(db, args, sql`archived_at = now()`, signal);
}

export function unarchiveWhatsAppConversation(
  db: Db,
  args: ConversationArgs,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  return updateConversationAsMember(db, args, sql`archived_at = NULL`, signal);
}

export async function assignWhatsAppConversation(
  db: Db,
  args: ConversationArgs & { userId: string | null },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  if (args.userId !== null) {
    const rows = await db.execute(sql`SELECT 1 FROM whatsapp_conversations c
      JOIN whatsapp_account_members m ON m.account_id = c.account_id
      WHERE c.id = ${args.conversationId}::uuid AND m.user_id = ${args.userId}::uuid`);
    signal.throwIfAborted();
    if (rows.rows.length === 0)
      return err(whatsAppInputInvalid("assignee is not a member of the account", {}));
  }
  return updateConversationAsMember(db, args, sql`assigned_user_id = ${args.userId}::uuid`, signal);
}

export async function whatsAppUnreadCount(
  db: Db,
  args: { actorId: string; accountId?: string },
  signal: AbortSignal,
): Promise<number> {
  signal.throwIfAborted();
  const scope =
    args.accountId === undefined ? sql`true` : sql`c.account_id = ${args.accountId}::uuid`;
  const rows = await db.execute(sql`SELECT count(*)::int AS count FROM whatsapp_conversations c
    WHERE ${memberOf(args.actorId, sql`c.account_id`)} AND ${scope}
      AND c.is_group = false AND c.archived_at IS NULL AND c.unread_count > 0`);
  signal.throwIfAborted();
  return (rows.rows[0] as { count: number }).count;
}
