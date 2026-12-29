import { sql } from "drizzle-orm";
import {
  WHATSAPP_MEDIA_PLACEHOLDERS,
  WHATSAPP_SNIPPET_LENGTH,
  type WhatsAppAccountStatus,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { isOptOutText } from "./bulk/optout";
import { registerOptOut } from "./bulk/store";
import { adoptJid } from "./conversations";
import { publishWhatsAppAccountUpdated, publishWhatsAppConversationUpdated } from "./events";
import { adoptWhatsAppName } from "./linking";
import type { MediaJob } from "./media";
import { phoneFromJid } from "./phone";
import { forgetQr } from "./qrCache";
import type { ConnectionState, ParsedMessage, StatusUpdate } from "./webhookParser";

export interface IngestAccount {
  id: string;
  instanceName: string;
}

export interface IngestResult {
  mediaJobs: MediaJob[];
  conversationsToLink: string[];
}

export function previewFor(message: Pick<ParsedMessage, "type" | "text">): string {
  const text = message.text?.trim() ?? "";
  if (text !== "") return text.slice(0, WHATSAPP_SNIPPET_LENGTH);
  return WHATSAPP_MEDIA_PLACEHOLDERS[message.type] ?? "";
}

async function upsertConversation(
  db: Db,
  account: IngestAccount,
  message: ParsedMessage,
  signal: AbortSignal,
): Promise<{ id: string; personId: string | null }> {
  const rows = await db.execute(sql`INSERT INTO whatsapp_conversations
      (account_id, remote_jid, is_group, contact_phone, contact_name)
    VALUES (${account.id}::uuid, ${message.remoteJid}, ${message.isGroup}, ${message.contactPhone},
      ${message.pushName})
    ON CONFLICT (account_id, remote_jid) DO UPDATE SET
      contact_phone = COALESCE(whatsapp_conversations.contact_phone, EXCLUDED.contact_phone),
      contact_name = COALESCE(EXCLUDED.contact_name, whatsapp_conversations.contact_name)
    RETURNING id, person_id`);
  signal.throwIfAborted();
  const row = rows.rows[0] as { id: string; person_id: string | null };
  return { id: row.id, personId: row.person_id };
}

async function insertMessage(
  db: Db,
  conversationId: string,
  message: ParsedMessage,
  signal: AbortSignal,
): Promise<string | null> {
  const inbound = !message.fromMe;
  const rows = await db.execute(sql`INSERT INTO whatsapp_messages
      (conversation_id, wa_message_id, direction, type, text, media_mime, media_name, media_size,
       media_seconds, latitude, longitude, quoted_wa_message_id, reaction_emoji, status, sent_at)
    VALUES (${conversationId}::uuid, ${message.waMessageId},
      ${inbound ? "inbound" : "outbound"}::whatsapp_message_direction,
      ${message.type}::whatsapp_message_type, ${message.text}, ${message.mediaMime},
      ${message.mediaName}, ${message.mediaSize}, ${message.mediaSeconds}, ${message.latitude},
      ${message.longitude}, ${message.quotedWaMessageId}, ${message.reactionEmoji},
      ${inbound ? "delivered" : "sent"}::whatsapp_message_status, ${message.sentAt.toISOString()}::timestamptz)
    ON CONFLICT (conversation_id, wa_message_id) DO NOTHING
    RETURNING id`);
  signal.throwIfAborted();
  const row = rows.rows[0] as { id: string } | undefined;
  return row?.id ?? null;
}

async function touchConversation(
  db: Db,
  conversationId: string,
  message: ParsedMessage,
  signal: AbortSignal,
): Promise<void> {
  const inbound = !message.fromMe;
  const at = message.sentAt.toISOString();
  await db.execute(sql`UPDATE whatsapp_conversations SET
      last_message_preview = CASE WHEN last_message_at IS NULL OR ${at}::timestamptz >= last_message_at
        THEN ${previewFor(message)} ELSE last_message_preview END,
      last_message_at = GREATEST(last_message_at, ${at}::timestamptz),
      last_inbound_at = CASE WHEN ${inbound} THEN GREATEST(last_inbound_at, ${at}::timestamptz)
        ELSE last_inbound_at END,
      unread_count = unread_count + ${inbound ? 1 : 0},
      archived_at = CASE WHEN ${inbound} THEN NULL ELSE archived_at END,
      updated_at = now()
    WHERE id = ${conversationId}::uuid`);
  signal.throwIfAborted();
}

function mediaJobFor(
  account: IngestAccount,
  conversationId: string,
  messageId: string,
  message: ParsedMessage,
): MediaJob {
  return {
    accountId: account.id,
    instanceName: account.instanceName,
    conversationId,
    messageId,
    waMessageId: message.waMessageId,
    type: message.type,
    mime: message.mediaMime,
    name: message.mediaName,
    declaredSize: message.mediaSize,
    inlineBase64: message.inlineBase64,
  };
}

async function applyOptOut(db: Db, message: ParsedMessage, signal: AbortSignal): Promise<void> {
  if (message.fromMe || message.type !== "text" || message.contactPhone === null) return;
  if (isOptOutText(message.text)) await registerOptOut(db, message.contactPhone, signal);
}

async function ingestOne(
  db: Db,
  account: IngestAccount,
  message: ParsedMessage,
  result: IngestResult,
  signal: AbortSignal,
): Promise<void> {
  if (message.contactPhone !== null)
    await adoptJid(
      db,
      { accountId: account.id, remoteJid: message.remoteJid, phone: message.contactPhone },
      signal,
    );
  const conversation = await upsertConversation(db, account, message, signal);
  const messageId = await insertMessage(db, conversation.id, message, signal);
  if (messageId === null) return;
  if (message.pushName !== null && !message.fromMe)
    await adoptWhatsAppName(db, conversation.id, message.pushName, signal);
  if (message.type !== "reaction") await touchConversation(db, conversation.id, message, signal);
  await applyOptOut(db, message, signal);
  await publishWhatsAppConversationUpdated(db, conversation.id, null, signal);
  if (message.hasMedia)
    result.mediaJobs.push(mediaJobFor(account, conversation.id, messageId, message));
  const needsLink = conversation.personId === null && message.contactPhone !== null;
  if (needsLink && !result.conversationsToLink.includes(conversation.id))
    result.conversationsToLink.push(conversation.id);
}

export async function ingestMessages(
  db: Db,
  account: IngestAccount,
  messages: ParsedMessage[],
  signal: AbortSignal,
): Promise<IngestResult> {
  const result: IngestResult = { mediaJobs: [], conversationsToLink: [] };
  for (const message of messages) {
    if (!message.isGroup) await ingestOne(db, account, message, result, signal);
  }
  return result;
}

export async function applyStatuses(
  db: Db,
  account: IngestAccount,
  updates: StatusUpdate[],
  signal: AbortSignal,
): Promise<void> {
  for (const update of updates) {
    const rows =
      await db.execute(sql`UPDATE whatsapp_messages m SET status = ${update.status}::whatsapp_message_status
      FROM whatsapp_conversations c
      WHERE c.id = m.conversation_id AND c.account_id = ${account.id}::uuid
        AND m.wa_message_id = ${update.waMessageId} AND m.direction = 'outbound'
        AND CASE ${update.status}
          WHEN 'failed' THEN m.status IN ('pending', 'sent')
          ELSE (CASE m.status WHEN 'pending' THEN 0 WHEN 'failed' THEN 0 WHEN 'sent' THEN 1
                  WHEN 'delivered' THEN 2 ELSE 3 END)
            < (CASE ${update.status} WHEN 'pending' THEN 0 WHEN 'sent' THEN 1
                  WHEN 'delivered' THEN 2 ELSE 3 END)
        END
      RETURNING c.id AS conversation_id`);
    signal.throwIfAborted();
    for (const row of rows.rows as { conversation_id: string }[])
      await publishWhatsAppConversationUpdated(db, row.conversation_id, null, signal);
  }
}

const STATE_TO_STATUS: Record<ConnectionState, WhatsAppAccountStatus> = {
  open: "connected",
  connecting: "connecting",
  close: "disconnected",
};

export async function applyConnection(
  db: Db,
  account: IngestAccount,
  state: ConnectionState,
  wuid: string | null,
  signal: AbortSignal,
): Promise<void> {
  const phone = wuid === null ? null : phoneFromJid(wuid);
  await db.execute(sql`UPDATE whatsapp_accounts SET
      status = ${STATE_TO_STATUS[state]}::whatsapp_account_status,
      phone = CASE WHEN ${state} = 'open' THEN COALESCE(${phone}, phone) ELSE phone END,
      last_error = CASE WHEN ${state} = 'open' THEN NULL ELSE last_error END,
      last_event_at = now(), updated_at = now()
    WHERE id = ${account.id}::uuid`);
  signal.throwIfAborted();
  if (state === "open") forgetQr(account.id);
  await publishWhatsAppAccountUpdated(db, account.id, null, signal);
}

export async function touchAccountEvent(
  db: Db,
  account: IngestAccount,
  signal: AbortSignal,
): Promise<void> {
  await db.execute(
    sql`UPDATE whatsapp_accounts SET last_event_at = now() WHERE id = ${account.id}::uuid`,
  );
  signal.throwIfAborted();
}
