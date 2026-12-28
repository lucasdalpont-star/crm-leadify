import { sql } from "drizzle-orm";
import {
  EMAIL_BULK_BOUNCE_LOOKBACK_DAYS,
  EMAIL_BULK_MAX_SKIPS_PER_TICK,
} from "@/constants/emailBulk";
import type { Db } from "@/db/client";
import { BOUNCE_SENDER_SQL_PATTERN, bouncedAddresses } from "./bounce";
import { type BulkEngineDeps, claimNext, completeIfDone } from "./claim";
import { deliver } from "./deliver";
import { suppressEmail } from "./unsubscribe";

export async function sweepBounces(db: Db, now: Date, signal: AbortSignal): Promise<void> {
  const since = new Date(now.getTime() - EMAIL_BULK_BOUNCE_LOOKBACK_DAYS * 86_400_000);
  const rows = await db.execute(sql`SELECT DISTINCT m.id,
      COALESCE(m.body_text, '') || ' ' || COALESCE(m.body_html, '') AS body,
      m.account_id AS "accountId"
    FROM email_messages m
    WHERE m.direction = 'inbound' AND m.created_at >= ${since.toISOString()}::timestamptz
      AND m.from_email::text ~* ${BOUNCE_SENDER_SQL_PATTERN}
      AND EXISTS (SELECT 1 FROM email_bulk_campaigns c WHERE c.account_id = m.account_id)`);
  signal.throwIfAborted();
  for (const row of rows.rows as { body: string; accountId: string }[]) {
    for (const email of bouncedAddresses(row.body)) {
      const sent = await db.execute(sql`SELECT 1 FROM email_bulk_recipients r
        JOIN email_bulk_campaigns c ON c.id = r.campaign_id
        WHERE c.account_id = ${row.accountId}::uuid AND r.email = ${email}
          AND (r.status = 'sent' OR r.delivery_uncertain)
          AND NOT EXISTS (SELECT 1 FROM email_bulk_suppressions s WHERE s.email = r.email)
        LIMIT 1`);
      if (sent.rows.length > 0) await suppressEmail(db, email, "bounce", signal);
    }
  }
}

async function processMailbox(deps: BulkEngineDeps, accountId: string): Promise<void> {
  for (let i = 0; i < EMAIL_BULK_MAX_SKIPS_PER_TICK; i++) {
    const recipient = await claimNext(deps, accountId);
    if (recipient === null) return;
    const outcome = await deliver(deps, recipient);
    await completeIfDone(deps.db, recipient.campaignId);
    if (outcome === "done") return;
  }
}

export async function runEmailBulkTick(deps: BulkEngineDeps, signal: AbortSignal): Promise<void> {
  await sweepBounces(deps.db, deps.now(), signal);
  const rows = await deps.db.execute(
    sql`SELECT DISTINCT c.account_id AS "accountId" FROM email_bulk_campaigns c
      WHERE c.status = 'sending' OR EXISTS (SELECT 1 FROM email_bulk_recipients r
        WHERE r.campaign_id = c.id AND r.status = 'sending')`,
  );
  for (const row of rows.rows as { accountId: string }[]) {
    signal.throwIfAborted();
    try {
      await processMailbox(deps, row.accountId);
    } catch (error) {
      console.error("[email bulk] mailbox run failed", { accountId: row.accountId, error });
    }
  }
}
