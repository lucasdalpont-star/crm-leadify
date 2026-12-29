import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { buildUuidArray } from "@/features/permissions/sql";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { autoLinkConversation } from "./linking";
import { jidFromPhone, phoneMatchTail, samePhone } from "./phone";

export interface PhoneConversation {
  id: string;
  accountId: string;
  remoteJid: string;
}

export async function findConversationsByPhone(
  db: DbOrTx,
  accountIds: string[],
  phone: string,
  signal: AbortSignal,
): Promise<PhoneConversation[]> {
  const tail = phoneMatchTail(phone);
  if (tail === null || accountIds.length === 0) return [];
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT id, account_id AS "accountId",
      remote_jid AS "remoteJid", contact_phone AS "contactPhone"
    FROM whatsapp_conversations
    WHERE account_id = ANY(${buildUuidArray(accountIds)}) AND is_group = false
      AND contact_phone IS NOT NULL
      AND right(regexp_replace(contact_phone, '[^0-9]', '', 'g'), 8) = ${tail}
    ORDER BY last_message_at DESC NULLS LAST, created_at, id`);
  signal.throwIfAborted();
  return (rows.rows as unknown as (PhoneConversation & { contactPhone: string })[]).filter((row) =>
    samePhone(row.contactPhone, phone),
  );
}

export async function ensureConversation(
  db: Db,
  args: { accountId: string; phone: string; name: string | null },
  signal: AbortSignal,
): Promise<string> {
  const [found] = await findConversationsByPhone(db, [args.accountId], args.phone, signal);
  if (found !== undefined) return found.id;
  const created = await db.execute(sql`INSERT INTO whatsapp_conversations
      (account_id, remote_jid, is_group, contact_phone, contact_name)
    VALUES (${args.accountId}::uuid, ${jidFromPhone(args.phone)}, false, ${args.phone}, ${args.name})
    ON CONFLICT (account_id, remote_jid) DO UPDATE SET updated_at = now()
    RETURNING id, person_id`);
  signal.throwIfAborted();
  return (created.rows[0] as { id: string }).id;
}

export async function tryAutoLink(
  db: Db,
  conversationId: string,
  signal: AbortSignal,
): Promise<void> {
  try {
    await autoLinkConversation(db, conversationId, signal);
  } catch (e) {
    signal.throwIfAborted();
    console.error("[whatsapp] auto link failed:", e instanceof Error ? e.name : "unknown");
  }
}

export async function adoptJid(
  db: Db,
  args: { accountId: string; remoteJid: string; phone: string },
  signal: AbortSignal,
): Promise<void> {
  const matches = await findConversationsByPhone(db, [args.accountId], args.phone, signal);
  const [other] = matches;
  if (other === undefined || matches.some((m) => m.remoteJid === args.remoteJid)) return;
  await db.execute(sql`UPDATE whatsapp_conversations
    SET remote_jid = ${args.remoteJid}, contact_phone = ${args.phone}, updated_at = now()
    WHERE id = ${other.id}::uuid`);
  signal.throwIfAborted();
}
