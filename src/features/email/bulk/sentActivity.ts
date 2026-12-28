import { sql } from "drizzle-orm";
import {
  EMAIL_BULK_ACTIVITY_TYPE_KEY,
  EMAIL_BULK_READ_TIMEOUT_MS,
  emailBulkActivitySubject,
} from "@/constants/emailBulk";
import type { Db } from "@/db/client";
import { createActivity } from "@/features/activities/repo";
import { hydrateActor } from "@/server/hydrateActor";

interface SentRow {
  personId: string;
  dealId: string;
  attemptedAt: Date | string;
  creatorId: string;
  assigneeId: string;
  subject: string;
  typeId: string;
}

async function createSentActivity(db: Db, recipientId: string): Promise<void> {
  const signal = AbortSignal.timeout(EMAIL_BULK_READ_TIMEOUT_MS);
  const rows = await db.execute(sql`SELECT r.person_id AS "personId", r.deal_id AS "dealId",
      r.attempted_at AS "attemptedAt", c.created_by_user_id AS "creatorId",
      COALESCE(u.id, c.created_by_user_id) AS "assigneeId", s.payload->>'subject' AS subject,
      t.id AS "typeId"
    FROM email_bulk_recipients r
    JOIN email_bulk_campaigns c ON c.id = r.campaign_id
    JOIN email_send_attempts s ON s.account_id = c.account_id
      AND s.idempotency_key = r.idempotency_key
    JOIN activity_types t ON t.key = ${EMAIL_BULK_ACTIVITY_TYPE_KEY}
    JOIN deals d ON d.id = r.deal_id
    LEFT JOIN users u ON u.id = d.owner_id AND u.is_active
    WHERE r.id = ${recipientId}::uuid`);
  const sent = rows.rows[0] as SentRow | undefined;
  if (sent === undefined) return;
  const actor = await hydrateActor(db, sent.creatorId, signal);
  if (actor === null) return;
  const at = new Date(sent.attemptedAt);
  const created = await createActivity(
    db,
    actor,
    {
      typeId: sent.typeId,
      subject: emailBulkActivitySubject(sent.subject),
      dueAt: at.toISOString(),
      done: true,
      dealId: sent.dealId,
      personId: sent.personId,
      assigneeId: sent.assigneeId,
    },
    signal,
    { doneAtOverride: at, scheduleReminder: false },
  );
  if (!created.ok)
    console.error("[email bulk] sent activity refused", {
      recipientId,
      errorId: created.error.id,
    });
}

export async function recordSentActivity(db: Db, recipientId: string): Promise<void> {
  try {
    await db.transaction((tx) => createSentActivity(tx, recipientId));
  } catch (error) {
    console.error("[email bulk] sent activity failed", { recipientId, error });
  }
}
