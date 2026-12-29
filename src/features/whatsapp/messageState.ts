import { type SQL, sql } from "drizzle-orm";
import { WHATSAPP_DELETED_LABEL, WHATSAPP_SNIPPET_LENGTH } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { publishWhatsAppConversationUpdated } from "./events";
import type { MessageChange } from "./webhookParser";

async function refreshPreview(
  db: DbOrTx,
  messageId: string,
  preview: string,
  signal: AbortSignal,
): Promise<void> {
  await db.execute(sql`UPDATE whatsapp_conversations c SET last_message_preview = ${preview}
    FROM whatsapp_messages m
    WHERE m.id = ${messageId}::uuid AND c.id = m.conversation_id
      AND NOT EXISTS (SELECT 1 FROM whatsapp_messages n
        WHERE n.conversation_id = m.conversation_id AND n.type <> 'reaction'
          AND n.sent_at > m.sent_at)`);
  signal.throwIfAborted();
}

export async function storeMessageChange(
  db: DbOrTx,
  where: SQL,
  change: Pick<MessageChange, "text" | "deleted">,
  actorId: string | null,
  signal: AbortSignal,
): Promise<void> {
  const set = change.deleted
    ? sql`deleted_at = now()`
    : sql`text = ${change.text}, edited_at = now()`;
  const differs = change.deleted ? sql`true` : sql`m.text IS DISTINCT FROM ${change.text}`;
  const rows = await db.execute(sql`UPDATE whatsapp_messages m SET ${set}
    WHERE ${where} AND m.deleted_at IS NULL AND m.type <> 'reaction' AND ${differs}
    RETURNING m.id, m.conversation_id`);
  signal.throwIfAborted();
  const preview = change.deleted
    ? WHATSAPP_DELETED_LABEL
    : (change.text ?? "").slice(0, WHATSAPP_SNIPPET_LENGTH);
  for (const row of rows.rows as { id: string; conversation_id: string }[]) {
    await refreshPreview(db, row.id, preview, signal);
    await publishWhatsAppConversationUpdated(db, row.conversation_id, actorId, signal);
  }
}

export async function applyMessageChanges(
  db: Db,
  accountId: string,
  changes: MessageChange[],
  signal: AbortSignal,
): Promise<void> {
  for (const change of changes) {
    const where = sql`m.wa_message_id = ${change.waMessageId} AND EXISTS (
      SELECT 1 FROM whatsapp_conversations c
      WHERE c.id = m.conversation_id AND c.account_id = ${accountId}::uuid)`;
    await storeMessageChange(db, where, change, null, signal);
  }
}
