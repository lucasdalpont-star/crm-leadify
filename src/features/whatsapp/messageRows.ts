import { sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import {
  WHATSAPP_DELETED_LABEL,
  WHATSAPP_MEDIA_URL_PREFIX,
  WHATSAPP_MESSAGES_PAGE_SIZE,
  type WhatsAppMessageDirection,
  type WhatsAppMessageStatus,
  type WhatsAppMessageType,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { err, ok, type Result } from "@/types/result";
import { decodeWhatsAppCursor, encodeWhatsAppCursor } from "./cursor";
import { isoUtc, sortKey } from "./sqlTime";
import type { WhatsAppMessagePage, WhatsAppMessageRow, WhatsAppReaction } from "./types";

const MEDIA_TYPES: ReadonlySet<WhatsAppMessageType> = new Set([
  "image",
  "video",
  "gif",
  "audio",
  "voice",
  "document",
  "sticker",
]);

interface MessageSqlRow {
  id: string;
  wa_message_id: string;
  direction: WhatsAppMessageDirection;
  type: WhatsAppMessageType;
  text: string | null;
  media_key: string | null;
  media_mime: string | null;
  media_name: string | null;
  media_size: number | null;
  media_seconds: number | null;
  latitude: number | null;
  longitude: number | null;
  status: WhatsAppMessageStatus;
  error: string | null;
  sent_at: string;
  sort_key: string;
  sent_by_user_id: string | null;
  sent_by_name: string | null;
  edited_at: string | null;
  favorite: boolean;
  deleted: boolean;
  quoted_id: string | null;
  quoted_wa_message_id: string | null;
  quoted_direction: WhatsAppMessageDirection | null;
  quoted_type: WhatsAppMessageType | null;
  quoted_text: string | null;
}

interface ReactionSqlRow {
  target: string;
  direction: WhatsAppMessageDirection;
  emoji: string | null;
}

function withoutContent(row: WhatsAppMessageRow): WhatsAppMessageRow {
  return {
    ...row,
    text: null,
    media: null,
    mediaFailed: false,
    latitude: null,
    longitude: null,
    quoted: null,
    reactions: [],
    editedAt: null,
    deleted: true,
  };
}

function toRow(m: MessageSqlRow, reactions: WhatsAppReaction[]): WhatsAppMessageRow {
  const hasMedia = m.media_key !== null;
  const row: WhatsAppMessageRow = {
    id: m.id,
    waMessageId: m.wa_message_id,
    direction: m.direction,
    type: m.type,
    text: m.text,
    media: hasMedia
      ? {
          url: `${WHATSAPP_MEDIA_URL_PREFIX}${m.id}`,
          mime: m.media_mime,
          name: m.media_name,
          sizeBytes: m.media_size,
          seconds: m.media_seconds,
        }
      : null,
    mediaFailed:
      !hasMedia && MEDIA_TYPES.has(m.type) && m.direction === "inbound" && m.error !== null,
    latitude: m.latitude,
    longitude: m.longitude,
    quoted:
      m.quoted_id !== null && m.quoted_type !== null && m.quoted_direction !== null
        ? {
            id: m.quoted_id,
            waMessageId: m.quoted_wa_message_id ?? "",
            direction: m.quoted_direction,
            type: m.quoted_type,
            text: m.quoted_text,
          }
        : null,
    reactions,
    status: m.status,
    error: m.error,
    sentAt: m.sent_at,
    sentByUserId: m.sent_by_user_id,
    sentByName: m.sent_by_name,
    editedAt: m.edited_at,
    stickerFavorite: m.favorite,
    deleted: false,
  };
  return m.deleted ? withoutContent(row) : row;
}

async function loadReactions(
  db: Db,
  conversationId: string,
  waIds: string[],
  signal: AbortSignal,
): Promise<Map<string, WhatsAppReaction[]>> {
  const out = new Map<string, WhatsAppReaction[]>();
  if (waIds.length === 0) return out;
  const rows = await db.execute(sql`SELECT DISTINCT ON (r.quoted_wa_message_id, r.direction)
      r.quoted_wa_message_id AS target, r.direction, r.reaction_emoji AS emoji
    FROM whatsapp_messages r
    WHERE r.conversation_id = ${conversationId}::uuid AND r.type = 'reaction'
      AND r.quoted_wa_message_id = ANY(${sql.param(waIds)}::text[])
    ORDER BY r.quoted_wa_message_id, r.direction, r.sent_at DESC, r.id DESC`);
  signal.throwIfAborted();
  for (const r of rows.rows as unknown as ReactionSqlRow[]) {
    if (r.emoji === null) continue;
    const list = out.get(r.target) ?? [];
    list.push({ emoji: r.emoji, direction: r.direction });
    out.set(r.target, list);
  }
  return out;
}

export async function readMessagesPage(
  db: Db,
  args: { conversationId: string; cursor?: string },
  signal: AbortSignal,
): Promise<Result<WhatsAppMessagePage, AppError>> {
  const cursor = args.cursor === undefined ? null : decodeWhatsAppCursor(args.cursor);
  if (cursor !== null && !cursor.ok) return err(cursor.error);
  const before =
    cursor === null
      ? sql`true`
      : sql`(m.sent_at, m.id) < (${cursor.value.at}::timestamptz, ${cursor.value.id}::uuid)`;
  const rows = await db.execute(sql`SELECT m.id, m.wa_message_id, m.direction, m.type, m.text,
      m.media_key, m.media_mime, m.media_name, m.media_size, m.media_seconds, m.latitude,
      m.longitude, m.status, m.error, ${isoUtc(sql`m.sent_at`)} AS sent_at,
      ${sortKey(sql`m.sent_at`)} AS sort_key, m.sent_by_user_id, u.name AS sent_by_name,
      ${isoUtc(sql`m.edited_at`)} AS edited_at, m.deleted_at IS NOT NULL AS deleted,
      m.sticker_favorited_at IS NOT NULL AS favorite,
      q.id AS quoted_id, q.wa_message_id AS quoted_wa_message_id, q.direction AS quoted_direction,
      q.type AS quoted_type,
      CASE WHEN q.deleted_at IS NULL THEN q.text ELSE ${WHATSAPP_DELETED_LABEL} END AS quoted_text
    FROM whatsapp_messages m
    LEFT JOIN users u ON u.id = m.sent_by_user_id
    LEFT JOIN whatsapp_messages q ON q.conversation_id = m.conversation_id
      AND q.wa_message_id = m.quoted_wa_message_id AND m.type <> 'reaction'
    WHERE m.conversation_id = ${args.conversationId}::uuid AND m.type <> 'reaction' AND ${before}
    ORDER BY m.sent_at DESC, m.id DESC LIMIT ${WHATSAPP_MESSAGES_PAGE_SIZE + 1}`);
  signal.throwIfAborted();
  const page = rows.rows as unknown as MessageSqlRow[];
  const shown = page.slice(0, WHATSAPP_MESSAGES_PAGE_SIZE);
  const oldest = shown.at(-1);
  const reactions = await loadReactions(
    db,
    args.conversationId,
    shown.map((m) => m.wa_message_id),
    signal,
  );
  return ok({
    messages: shown.reverse().map((m) => toRow(m, reactions.get(m.wa_message_id) ?? [])),
    nextCursor:
      page.length > WHATSAPP_MESSAGES_PAGE_SIZE && oldest !== undefined
        ? encodeWhatsAppCursor({ at: oldest.sort_key, id: oldest.id })
        : null,
  });
}
