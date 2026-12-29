import { sql } from "drizzle-orm";
import { wsChannel } from "@/constants/wsChannels";
import type { Db } from "@/db/client";
import { notifyEmailOpened } from "@/features/notifications/emailOpened";
import { notifyEmailClicked } from "@/features/notifications/wire";
import { publishEvent } from "@/server/notify";
import type { DbOrTx } from "@/server/realtime/channelVersions";

export interface TokenRow {
  id: string;
  send_attempt_id: string;
  message_id: string | null;
  recipient: string;
  target_url: string | null;
  disabled: boolean;
}

async function loadToken(
  db: DbOrTx,
  token: string,
  signal: AbortSignal,
): Promise<{ row: TokenRow; ownerId: string | null } | null> {
  const res = await db.execute(sql`
    SELECT t.id, t.send_attempt_id, t.message_id, t.recipient, t.target_url, t.disabled,
      COALESCE(a.user_id, m.sent_by_user_id) AS owner_id
    FROM email_tracking_tokens t
    JOIN email_send_attempts s ON s.id = t.send_attempt_id
    JOIN email_accounts a ON a.id = s.account_id
    LEFT JOIN email_messages m ON m.id = t.message_id
    WHERE t.token = ${token}
  `);
  signal.throwIfAborted();
  const row = res.rows[0] as (TokenRow & { owner_id: string | null }) | undefined;
  if (row === undefined) return null;
  return {
    row: {
      id: row.id,
      send_attempt_id: row.send_attempt_id,
      message_id: row.message_id,
      recipient: row.recipient,
      target_url: row.target_url,
      disabled: row.disabled,
    },
    ownerId: row.owner_id,
  };
}

export async function loadTokenRow(
  db: DbOrTx,
  token: string,
  signal: AbortSignal,
): Promise<TokenRow | null> {
  const loaded = await loadToken(db, token, signal);
  return loaded?.row ?? null;
}

async function isFirstOpen(tx: DbOrTx, messageId: string, signal: AbortSignal): Promise<boolean> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${messageId}, 0))`);
  const prior = await tx.execute(sql`
    SELECT 1 FROM email_tracking_events
    WHERE message_id = ${messageId} AND event_type = 'open' LIMIT 1
  `);
  signal.throwIfAborted();
  return prior.rows.length === 0;
}

export async function recordEvent(
  db: Db,
  token: string,
  userAgent: string | null,
  kind: "open" | "click",
  signal: AbortSignal,
): Promise<TokenRow | null> {
  const loaded = await loadToken(db, token, signal);
  if (loaded === null) return null;
  const { row, ownerId } = loaded;

  if (row.disabled || row.message_id === null) return row;
  const messageId = row.message_id;

  const recorded = await db.transaction(async (tx) => {
    const firstOpen = kind === "open" && (await isFirstOpen(tx, messageId, signal));
    const ins = await tx.execute(sql`
      INSERT INTO email_tracking_events (token_id, message_id, event_type, recipient, target_url, user_agent)
      VALUES (${row.id}, ${messageId}, ${kind}, ${row.recipient}, ${row.target_url}, ${userAgent})
      RETURNING id
    `);
    if (ownerId !== null) {
      await publishEvent(
        tx,
        {
          v: 1,
          channel: wsChannel.user(ownerId),
          ts: new Date().toISOString(),
          actorId: null,
          type: "email_tracking",
          data: { sendAttemptId: row.send_attempt_id, kind },
        },
        signal,
      );
    }
    const inserted = ins.rows[0] as { id: string } | undefined;
    return { eventId: inserted?.id ?? null, firstOpen };
  });

  const { eventId, firstOpen } = recorded;
  if (eventId !== null && (kind === "click" || firstOpen)) {
    try {
      const msgRow = (
        await db.execute(sql`SELECT thread_id FROM email_messages WHERE id = ${messageId}`)
      ).rows[0] as { thread_id: string } | undefined;
      if (msgRow !== undefined) {
        const event = { threadId: msgRow.thread_id, messageId, eventId, signal };
        if (kind === "open") await notifyEmailOpened(db, event);
        else if (ownerId !== null)
          await notifyEmailClicked(db, { ...event, mailboxOwnerId: ownerId });
      }
    } catch (err) {
      console.warn("recordEvent: notification failed (best-effort)", { err });
    }
  }

  return row;
}
