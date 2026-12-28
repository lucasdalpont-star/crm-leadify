import type { PgBoss } from "pg-boss";
import { PGBOSS_QUEUE_TELEPHONY_SYNC } from "@/constants/jobNames";
import { db } from "@/db/client";
import { CALL_SYNC_CRON, CALL_SYNC_RUN_TIMEOUT_MS } from "./constants";
import { syncTelephonyCalls } from "./sync";

export async function registerTelephonySyncJob(boss: PgBoss): Promise<void> {
  const lastSuccess = new Map<string, number>();
  await boss.createQueue(PGBOSS_QUEUE_TELEPHONY_SYNC, { policy: "exclusive" });
  await boss.work(PGBOSS_QUEUE_TELEPHONY_SYNC, async () => {
    await syncTelephonyCalls(db, lastSuccess, AbortSignal.timeout(CALL_SYNC_RUN_TIMEOUT_MS));
  });
  await boss.schedule(PGBOSS_QUEUE_TELEPHONY_SYNC, CALL_SYNC_CRON);
  await boss.send(PGBOSS_QUEUE_TELEPHONY_SYNC, {});
}
