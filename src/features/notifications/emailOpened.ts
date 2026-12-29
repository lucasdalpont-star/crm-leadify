import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { enqueueEmailNotification } from "./emailDispatch";
import { createNotification } from "./produce";

interface OpenContext {
  dealId: string | null;
  dealTitle: string | null;
  dealOwnerId: string | null;
  contactName: string;
  senderId: string | null;
}

async function loadContext(
  db: Db,
  messageId: string,
  signal: AbortSignal,
): Promise<OpenContext | null> {
  const res = await db.execute(sql`
    SELECT d.id AS "dealId", d.title AS "dealTitle", d.owner_id AS "dealOwnerId",
      COALESCE(p.name, e.recipient) AS "contactName",
      COALESCE(a.user_id, m.sent_by_user_id) AS "senderId"
    FROM email_messages m
    JOIN email_threads t ON t.id = m.thread_id
    JOIN email_accounts a ON a.id = m.account_id
    LEFT JOIN deals d ON d.id = t.deal_id
    LEFT JOIN persons p ON p.id = t.person_id
    LEFT JOIN LATERAL (SELECT recipient::text AS recipient FROM email_tracking_events
      WHERE message_id = m.id LIMIT 1) e ON true
    WHERE m.id = ${messageId}
  `);
  signal.throwIfAborted();
  return (res.rows[0] as OpenContext | undefined) ?? null;
}

interface Candidate {
  recipientId: string;
  entityType: "deal" | "email_message";
  entityId: string;
}

function candidates(context: OpenContext, messageId: string): Candidate[] {
  const list: Candidate[] = [];
  const { dealId, dealOwnerId, senderId } = context;
  if (dealId !== null && dealOwnerId !== null)
    list.push({ recipientId: dealOwnerId, entityType: "deal", entityId: dealId });
  if (senderId === null) return list;
  if (dealId !== null) list.push({ recipientId: senderId, entityType: "deal", entityId: dealId });
  list.push({ recipientId: senderId, entityType: "email_message", entityId: messageId });
  return list;
}

export async function notifyEmailOpened(
  db: Db,
  args: {
    threadId: string;
    messageId: string;
    eventId: string;
    signal: AbortSignal;
  },
): Promise<void> {
  const { threadId, messageId, eventId, signal } = args;
  const context = await loadContext(db, messageId, signal);
  if (context === null) return;
  const payload = {
    threadId,
    messageId,
    eventId,
    contactName: context.contactName,
    dealTitle: context.dealTitle,
  };

  for (const candidate of candidates(context, messageId)) {
    const created = await createNotification(
      db,
      { ...candidate, type: "email_open", actorId: null, payload },
      signal,
    );
    if (!created.ok) throw created.error;
    if ("suppressed" in created.value) continue;
    await enqueueEmailNotification(
      db,
      created.value.notificationId,
      candidate.recipientId,
      "email_open",
      signal,
    );
    return;
  }
}
