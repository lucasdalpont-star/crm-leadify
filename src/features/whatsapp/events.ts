import { type SQL, sql } from "drizzle-orm";
import { wsChannel } from "@/constants/wsChannels";
import { publishEvent } from "@/server/notify";
import type { DbOrTx } from "@/server/realtime/channelVersions";

interface Recipient {
  conversation_id: string | null;
  account_id: string;
  user_id: string;
}

async function publishTo(
  db: DbOrTx,
  query: SQL,
  actorId: string | null,
  type: "whatsapp_conversation_updated" | "whatsapp_account_updated",
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const rows = await db.execute(query);
  signal.throwIfAborted();
  for (const row of rows.rows as unknown as Recipient[]) {
    const base = {
      v: 1 as const,
      channel: wsChannel.user(row.user_id),
      ts: new Date().toISOString(),
      actorId,
    };
    await publishEvent(
      db,
      type === "whatsapp_conversation_updated"
        ? {
            ...base,
            type,
            data: { conversationId: row.conversation_id ?? "", accountId: row.account_id },
          }
        : { ...base, type, data: { accountId: row.account_id } },
      signal,
    );
  }
}

export function publishWhatsAppConversationUpdated(
  db: DbOrTx,
  conversationId: string,
  actorId: string | null,
  signal: AbortSignal,
): Promise<void> {
  return publishTo(
    db,
    sql`SELECT c.id AS conversation_id, c.account_id, m.user_id
      FROM whatsapp_conversations c
      JOIN whatsapp_account_members m ON m.account_id = c.account_id
      WHERE c.id = ${conversationId}::uuid`,
    actorId,
    "whatsapp_conversation_updated",
    signal,
  );
}

export function publishWhatsAppAccountUpdated(
  db: DbOrTx,
  accountId: string,
  actorId: string | null,
  signal: AbortSignal,
): Promise<void> {
  return publishTo(
    db,
    sql`SELECT NULL::uuid AS conversation_id, m.account_id, m.user_id
      FROM whatsapp_account_members m WHERE m.account_id = ${accountId}::uuid`,
    actorId,
    "whatsapp_account_updated",
    signal,
  );
}
