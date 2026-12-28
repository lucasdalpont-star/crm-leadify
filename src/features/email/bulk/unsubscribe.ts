import { sql } from "drizzle-orm";
import { EMAIL_BULK_NOTES, type EmailBulkSuppressionReason } from "@/constants/emailBulk";
import type { Db } from "@/db/client";

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

export async function suppressEmail(
  db: Db,
  email: string,
  reason: EmailBulkSuppressionReason,
  signal: AbortSignal,
): Promise<void> {
  const note = reason === "bounce" ? EMAIL_BULK_NOTES.bounced : EMAIL_BULK_NOTES.unsubscribed;
  await db.transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO email_bulk_suppressions (email, reason)
      VALUES (${email}, ${reason}) ON CONFLICT (email) DO NOTHING`);
    await tx.execute(sql`UPDATE email_bulk_recipients SET status = 'skipped', error = ${note}
      WHERE email = ${email} AND status = 'pending'`);
  });
  signal.throwIfAborted();
}

export async function findUnsubscribeEmail(
  db: Db,
  token: string,
  signal: AbortSignal,
): Promise<string | null> {
  if (!TOKEN_SHAPE.test(token)) return null;
  const rows = await db.execute(
    sql`SELECT email FROM email_bulk_recipients WHERE unsubscribe_token = ${token}`,
  );
  signal.throwIfAborted();
  return (rows.rows[0] as { email: string } | undefined)?.email ?? null;
}

export async function unsubscribeByToken(
  db: Db,
  token: string,
  signal: AbortSignal,
): Promise<boolean> {
  const email = await findUnsubscribeEmail(db, token, signal);
  if (email === null) return false;
  await suppressEmail(db, email, "unsubscribe", signal);
  return true;
}
