import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import { WHATSAPP_MEDIA_PLACEHOLDERS, WHATSAPP_SNIPPET_LENGTH } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { MediaStorageClient } from "@/features/files/storage";
import { err, ok, type Result } from "@/types/result";
import { memberOf, whatsAppAccountNotFound } from "./access";
import { publishWhatsAppConversationUpdated } from "./events";
import type { EvolutionClient } from "./evolutionClient";
import type { QuotedRef } from "./evolutionPayloads";
import { mediaHash, mediaKeyFor } from "./media";
import { phoneFromJid } from "./phone";
import { dispatchSend } from "./sendDispatch";
import { readableSendError } from "./sendFailure";
import { validateSendInput } from "./sendValidation";
import type { WhatsAppSendInput, WhatsAppSendResult } from "./types";

interface SendTarget {
  account_id: string;
  instance_name: string;
  account_status: string;
  remote_jid: string;
  is_group: boolean;
}

interface QuotedRow {
  wa_message_id: string;
  direction: "inbound" | "outbound";
  text: string | null;
}

export interface SendDeps {
  db: Db;
  evo: EvolutionClient;
  storage: MediaStorageClient;
}

async function loadTarget(
  db: Db,
  actorId: string,
  conversationId: string,
  signal: AbortSignal,
): Promise<SendTarget | null> {
  const rows =
    await db.execute(sql`SELECT c.account_id, a.instance_name, a.status AS account_status,
      c.remote_jid, c.is_group
    FROM whatsapp_conversations c JOIN whatsapp_accounts a ON a.id = c.account_id
    WHERE c.id = ${conversationId}::uuid AND ${memberOf(actorId, sql`c.account_id`)}`);
  signal.throwIfAborted();
  return (rows.rows[0] as unknown as SendTarget | undefined) ?? null;
}

async function loadQuoted(
  db: Db,
  conversationId: string,
  remoteJid: string,
  quotedMessageId: string | null,
  signal: AbortSignal,
): Promise<QuotedRef | null> {
  if (quotedMessageId === null) return null;
  const rows = await db.execute(sql`SELECT wa_message_id, direction, text FROM whatsapp_messages
    WHERE id = ${quotedMessageId}::uuid AND conversation_id = ${conversationId}::uuid
      AND wa_message_id NOT LIKE 'pending-%'`);
  signal.throwIfAborted();
  const row = rows.rows[0] as unknown as QuotedRow | undefined;
  if (row === undefined) return null;
  return {
    waMessageId: row.wa_message_id,
    remoteJid,
    fromMe: row.direction === "outbound",
    text: row.text,
  };
}

export function recipientNumber(remoteJid: string, isGroup: boolean): string {
  return isGroup ? remoteJid : (phoneFromJid(remoteJid) ?? remoteJid);
}

function trimmedText(text: string | null): string | null {
  const value = text?.trim() ?? "";
  return value === "" ? null : value;
}

function previewOf(input: WhatsAppSendInput): string {
  const text = input.text?.trim() ?? "";
  if (text !== "") return text.slice(0, WHATSAPP_SNIPPET_LENGTH);
  return WHATSAPP_MEDIA_PLACEHOLDERS[input.kind] ?? "";
}

async function insertPending(
  db: Db,
  a: {
    id: string;
    conversationId: string;
    actorId: string;
    input: WhatsAppSendInput;
    quoted: QuotedRef | null;
    mediaKey: string | null;
  },
  signal: AbortSignal,
): Promise<void> {
  const file = a.input.file;
  await db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO whatsapp_messages
        (id, conversation_id, wa_message_id, direction, type, text, media_key, media_mime, media_name,
         media_size, media_sha256, quoted_wa_message_id, status, sent_at, sent_by_user_id)
      VALUES (${a.id}::uuid, ${a.conversationId}::uuid, ${`pending-${a.id}`}, 'outbound',
        ${a.input.kind}::whatsapp_message_type, ${trimmedText(a.input.text)}, ${a.mediaKey},
        ${file?.mime ?? null}, ${file?.name ?? null}, ${file?.bytes.length ?? null},
        ${file === null ? null : mediaHash(file.bytes)},
        ${a.quoted?.waMessageId ?? null}, 'pending', now(), ${a.actorId}::uuid)`);
    await tx.execute(sql`UPDATE whatsapp_conversations SET last_message_at = now(),
        last_message_preview = ${previewOf(a.input)}, unread_count = 0, archived_at = NULL,
        updated_at = now() WHERE id = ${a.conversationId}::uuid`);
    await publishWhatsAppConversationUpdated(tx, a.conversationId, a.actorId, signal);
  });
  signal.throwIfAborted();
}

async function markSent(
  db: Db,
  a: { id: string; conversationId: string; waMessageId: string; actorId: string },
  signal: AbortSignal,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`DELETE FROM whatsapp_messages
      WHERE conversation_id = ${a.conversationId}::uuid AND wa_message_id = ${a.waMessageId}
        AND id <> ${a.id}::uuid`);
    await tx.execute(sql`UPDATE whatsapp_messages SET wa_message_id = ${a.waMessageId},
        status = 'sent', error = NULL WHERE id = ${a.id}::uuid`);
    await publishWhatsAppConversationUpdated(tx, a.conversationId, a.actorId, signal);
  });
  signal.throwIfAborted();
}

async function markFailed(
  db: Db,
  a: { id: string; conversationId: string; actorId: string; error: string },
  signal: AbortSignal,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE whatsapp_messages SET status = 'failed', error = ${a.error}
      WHERE id = ${a.id}::uuid`);
    await publishWhatsAppConversationUpdated(tx, a.conversationId, a.actorId, signal);
  });
  signal.throwIfAborted();
}

export async function sendWhatsAppMessage(
  deps: SendDeps,
  actor: { id: string },
  input: WhatsAppSendInput,
  signal: AbortSignal,
): Promise<Result<WhatsAppSendResult, AppError>> {
  const { db } = deps;
  const valid = validateSendInput(input);
  if (!valid.ok) return valid;
  const target = await loadTarget(db, actor.id, input.conversationId, signal);
  if (target === null)
    return err(whatsAppAccountNotFound({ conversationId: input.conversationId }));
  if (target.account_status !== "connected")
    return err(new AppError(ERROR_IDS.WA_NOT_CONNECTED, "WhatsApp account is not connected", {}));
  const quoted = await loadQuoted(
    db,
    input.conversationId,
    target.remote_jid,
    input.quotedMessageId,
    signal,
  );
  const id = randomUUID();
  let mediaKey: string | null = null;
  if (input.file !== null) {
    const key = mediaKeyFor(target.account_id, id);
    const stored = await deps.storage.putObject(key, input.file.bytes, input.file.mime, signal);
    if (!stored.ok) return stored;
    mediaKey = key;
  }
  await insertPending(
    db,
    { id, conversationId: input.conversationId, actorId: actor.id, input, quoted, mediaKey },
    signal,
  );
  const sent = await dispatchSend(
    deps.evo,
    {
      instanceName: target.instance_name,
      number: recipientNumber(target.remote_jid, target.is_group),
      kind: input.kind,
      text: input.text,
      file: input.file,
      quoted,
    },
    signal,
  );
  if (!sent.ok) {
    const error = readableSendError(sent.error);
    await markFailed(
      db,
      { id, conversationId: input.conversationId, actorId: actor.id, error },
      signal,
    );
    return ok({ messageId: id, status: "failed", error });
  }
  await markSent(
    db,
    {
      id,
      conversationId: input.conversationId,
      waMessageId: sent.value.waMessageId,
      actorId: actor.id,
    },
    signal,
  );
  return ok({ messageId: id, status: "sent", error: null });
}

interface ReactionTarget {
  conversation_id: string;
  instance_name: string;
  account_status: string;
  remote_jid: string;
  wa_message_id: string;
  direction: "inbound" | "outbound";
}

export async function sendWhatsAppReaction(
  deps: Pick<SendDeps, "db" | "evo">,
  actor: { id: string },
  args: { messageId: string; emoji: string },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const { db } = deps;
  const rows = await db.execute(sql`SELECT c.id AS conversation_id, a.instance_name,
      a.status AS account_status, c.remote_jid, m.wa_message_id, m.direction
    FROM whatsapp_messages m
    JOIN whatsapp_conversations c ON c.id = m.conversation_id
    JOIN whatsapp_accounts a ON a.id = c.account_id
    WHERE m.id = ${args.messageId}::uuid AND ${memberOf(actor.id, sql`c.account_id`)}
      AND m.wa_message_id NOT LIKE 'pending-%'`);
  signal.throwIfAborted();
  const target = rows.rows[0] as unknown as ReactionTarget | undefined;
  if (target === undefined) return err(whatsAppAccountNotFound({ messageId: args.messageId }));
  if (target.account_status !== "connected")
    return err(new AppError(ERROR_IDS.WA_NOT_CONNECTED, "WhatsApp account is not connected", {}));
  const sent = await deps.evo.sendReaction(
    {
      instanceName: target.instance_name,
      key: {
        remoteJid: target.remote_jid,
        fromMe: target.direction === "outbound",
        id: target.wa_message_id,
      },
      emoji: args.emoji,
    },
    signal,
  );
  if (!sent.ok) return sent;
  await db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO whatsapp_messages
        (conversation_id, wa_message_id, direction, type, quoted_wa_message_id, reaction_emoji,
         status, sent_at, sent_by_user_id)
      VALUES (${target.conversation_id}::uuid, ${`reaction-${randomUUID()}`}, 'outbound', 'reaction',
        ${target.wa_message_id}, ${args.emoji === "" ? null : args.emoji}, 'sent', now(),
        ${actor.id}::uuid)`);
    await publishWhatsAppConversationUpdated(tx, target.conversation_id, actor.id, signal);
  });
  signal.throwIfAborted();
  return ok(undefined);
}
