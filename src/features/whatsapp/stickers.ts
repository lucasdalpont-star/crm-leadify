import { type SQL, sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import {
  WHATSAPP_MEDIA_URL_PREFIX,
  WHATSAPP_STICKER_FILE_NAME,
  WHATSAPP_STICKER_LIST_LIMIT,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { err, ok, type Result } from "@/types/result";
import { memberOf, whatsAppAccountNotFound } from "./access";
import { publishWhatsAppConversationUpdated } from "./events";
import { type SendDeps, sendWhatsAppMessage } from "./send";
import type { WhatsAppSendResult, WhatsAppSticker } from "./types";

const stickerKey = (alias: SQL): SQL =>
  sql`COALESCE(${alias}.media_sha256, ${alias}.media_size::text)`;

const usable = sql`m.type = 'sticker' AND m.media_key IS NOT NULL AND m.deleted_at IS NULL
  AND m.status <> 'failed' AND m.media_mime LIKE 'image/%'`;

export async function listStickers(
  db: Db,
  args: { actorId: string; conversationId: string },
  signal: AbortSignal,
): Promise<WhatsAppSticker[]> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT (array_agg(m.id ORDER BY m.sent_at DESC, m.id))[1] AS id,
      bool_or(m.sticker_favorited_at IS NOT NULL) AS favorite
    FROM whatsapp_messages m JOIN whatsapp_conversations c ON c.id = m.conversation_id
    WHERE ${usable} AND c.account_id = (SELECT s.account_id FROM whatsapp_conversations s
      WHERE s.id = ${args.conversationId}::uuid AND ${memberOf(args.actorId, sql`s.account_id`)})
    GROUP BY ${stickerKey(sql`m`)}
    ORDER BY favorite DESC, max(m.sent_at) DESC
    LIMIT ${WHATSAPP_STICKER_LIST_LIMIT}`);
  signal.throwIfAborted();
  return (rows.rows as { id: string; favorite: boolean }[]).map((r) => ({
    messageId: r.id,
    url: `${WHATSAPP_MEDIA_URL_PREFIX}${r.id}`,
    favorite: r.favorite,
  }));
}

export async function setStickerFavorite(
  db: Db,
  args: { actorId: string; messageId: string; favorite: boolean },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  signal.throwIfAborted();
  const value = args.favorite ? sql`now()` : sql`NULL`;
  const rows = await db.execute(sql`UPDATE whatsapp_messages m SET sticker_favorited_at = ${value}
    FROM whatsapp_conversations c, whatsapp_messages source
      JOIN whatsapp_conversations origin ON origin.id = source.conversation_id
    WHERE source.id = ${args.messageId}::uuid AND source.type = 'sticker'
      AND ${memberOf(args.actorId, sql`origin.account_id`)}
      AND c.id = m.conversation_id AND c.account_id = origin.account_id AND m.type = 'sticker'
      AND ${stickerKey(sql`m`)} = ${stickerKey(sql`source`)}
    RETURNING m.conversation_id`);
  signal.throwIfAborted();
  const touched = new Set(
    (rows.rows as { conversation_id: string }[]).map((r) => r.conversation_id),
  );
  if (touched.size === 0) return err(whatsAppAccountNotFound({ messageId: args.messageId }));
  for (const conversationId of touched)
    await publishWhatsAppConversationUpdated(db, conversationId, args.actorId, signal);
  return ok(undefined);
}

export async function sendStoredSticker(
  deps: SendDeps,
  actor: { id: string },
  args: { conversationId: string; stickerMessageId: string },
  signal: AbortSignal,
): Promise<Result<WhatsAppSendResult, AppError>> {
  const rows = await deps.db.execute(sql`SELECT m.media_key, m.media_mime
    FROM whatsapp_messages m JOIN whatsapp_conversations c ON c.id = m.conversation_id
    JOIN whatsapp_conversations target ON target.account_id = c.account_id
    WHERE m.id = ${args.stickerMessageId}::uuid AND target.id = ${args.conversationId}::uuid
      AND ${usable} AND ${memberOf(actor.id, sql`c.account_id`)}`);
  signal.throwIfAborted();
  const source = rows.rows[0] as { media_key: string; media_mime: string } | undefined;
  if (source === undefined)
    return err(whatsAppAccountNotFound({ messageId: args.stickerMessageId }));
  const bytes = await deps.storage.getObjectBytes(source.media_key, signal);
  if (!bytes.ok) return bytes;
  return sendWhatsAppMessage(
    deps,
    actor,
    {
      conversationId: args.conversationId,
      kind: "sticker",
      text: null,
      quotedMessageId: null,
      file: { bytes: bytes.value, mime: source.media_mime, name: WHATSAPP_STICKER_FILE_NAME },
    },
    signal,
  );
}
