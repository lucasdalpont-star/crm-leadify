import { sql } from "drizzle-orm";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import {
  WHATSAPP_TEXT_MAX,
  type WhatsAppMessageDirection,
  type WhatsAppMessageStatus,
  type WhatsAppMessageType,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { PermSetUser } from "@/features/permissions/effective";
import { err, ok, type Result } from "@/types/result";
import {
  canManageWhatsApp,
  memberOf,
  whatsAppAccountNotFound,
  whatsAppInputInvalid,
} from "./access";
import type { EvolutionClient, MessageKeyRef } from "./evolutionClient";
import { type ChangeActor, canDeleteMessage, canEditMessage } from "./messageLimits";
import { storeMessageChange } from "./messageState";
import { isoUtc } from "./sqlTime";

interface ChangeDeps {
  db: Db;
  evo: EvolutionClient;
}

interface TargetRow {
  instance_name: string;
  account_status: string;
  remote_jid: string;
  wa_message_id: string;
  direction: WhatsAppMessageDirection;
  type: WhatsAppMessageType;
  status: WhatsAppMessageStatus;
  sent_at: string;
  sent_by_user_id: string | null;
  deleted: boolean;
}

type Allowed = typeof canEditMessage;

async function loadChangeable(
  db: Db,
  actor: PermSetUser,
  messageId: string,
  allowed: Allowed,
  signal: AbortSignal,
): Promise<Result<{ instanceName: string; key: MessageKeyRef }, AppError>> {
  const rows = await db.execute(sql`SELECT a.instance_name, a.status AS account_status,
      c.remote_jid, m.wa_message_id, m.direction, m.type, m.status,
      ${isoUtc(sql`m.sent_at`)} AS sent_at, m.sent_by_user_id,
      m.deleted_at IS NOT NULL AS deleted
    FROM whatsapp_messages m
    JOIN whatsapp_conversations c ON c.id = m.conversation_id
    JOIN whatsapp_accounts a ON a.id = c.account_id
    WHERE m.id = ${messageId}::uuid AND ${memberOf(actor.id, sql`c.account_id`)}`);
  signal.throwIfAborted();
  const row = rows.rows[0] as unknown as TargetRow | undefined;
  if (row === undefined) return err(whatsAppAccountNotFound({ messageId }));
  const who: ChangeActor = { userId: actor.id, canManage: canManageWhatsApp(actor) };
  const message = {
    direction: row.direction,
    type: row.type,
    status: row.status,
    sentAt: row.sent_at,
    sentByUserId: row.sent_by_user_id,
    deleted: row.deleted,
    waMessageId: row.wa_message_id,
  };
  if (!allowed(message, who, Date.now()))
    return err(whatsAppInputInvalid("message can no longer be changed", { messageId }));
  if (row.account_status !== "connected")
    return err(new AppError(ERROR_IDS.WA_NOT_CONNECTED, "WhatsApp account is not connected", {}));
  return ok({
    instanceName: row.instance_name,
    key: { remoteJid: row.remote_jid, fromMe: true, id: row.wa_message_id },
  });
}

export async function editWhatsAppMessage(
  deps: ChangeDeps,
  actor: PermSetUser,
  args: { messageId: string; text: string },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const text = args.text.trim();
  if (text === "" || text.length > WHATSAPP_TEXT_MAX)
    return err(whatsAppInputInvalid("invalid text"));
  const target = await loadChangeable(deps.db, actor, args.messageId, canEditMessage, signal);
  if (!target.ok) return target;
  const { instanceName, key } = target.value;
  const sent = await deps.evo.updateMessage(
    { instanceName, number: key.remoteJid, key, text },
    signal,
  );
  if (!sent.ok) return sent;
  const where = sql`m.id = ${args.messageId}::uuid`;
  await storeMessageChange(deps.db, where, { text, deleted: false }, actor.id, signal);
  return ok(undefined);
}

export async function deleteWhatsAppMessage(
  deps: ChangeDeps,
  actor: PermSetUser,
  args: { messageId: string },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const target = await loadChangeable(deps.db, actor, args.messageId, canDeleteMessage, signal);
  if (!target.ok) return target;
  const sent = await deps.evo.deleteForEveryone(target.value, signal);
  if (!sent.ok) return sent;
  const where = sql`m.id = ${args.messageId}::uuid`;
  await storeMessageChange(deps.db, where, { text: null, deleted: true }, actor.id, signal);
  return ok(undefined);
}
