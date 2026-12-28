import type { PgBoss } from "pg-boss";
import { EMAIL_BULK_TICK_CRON, EMAIL_BULK_TICK_TIMEOUT_MS } from "@/constants/emailBulk";
import { PGBOSS_QUEUE_EMAIL_BULK_TICK } from "@/constants/jobNames";
import { db } from "@/db/client";
import { makeStorageClient } from "@/features/files/storage";
import { resolveProvider } from "../provider/resolveProvider";
import type { BulkEngineDeps } from "./claim";
import { runEmailBulkTick } from "./engine";

export async function registerEmailBulkJob(boss: PgBoss): Promise<void> {
  const deps: BulkEngineDeps = {
    db,
    storage: makeStorageClient(),
    resolveProvider: (accountId, signal) => resolveProvider(db, accountId, signal),
    now: () => new Date(),
    random: Math.random,
  };
  await boss.createQueue(PGBOSS_QUEUE_EMAIL_BULK_TICK, { policy: "exclusive" });
  await boss.work(PGBOSS_QUEUE_EMAIL_BULK_TICK, async () => {
    await runEmailBulkTick(deps, AbortSignal.timeout(EMAIL_BULK_TICK_TIMEOUT_MS));
  });
  await boss.schedule(PGBOSS_QUEUE_EMAIL_BULK_TICK, EMAIL_BULK_TICK_CRON);
}
