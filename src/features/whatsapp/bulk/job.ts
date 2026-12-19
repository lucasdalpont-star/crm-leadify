import type { PgBoss } from "pg-boss";
import { PGBOSS_QUEUE_WHATSAPP_BULK_TICK } from "@/constants/jobNames";
import {
  WHATSAPP_BULK_TICK_BUDGET_MS,
  WHATSAPP_BULK_TICK_CRON,
  WHATSAPP_BULK_TICK_TIMEOUT_MS,
} from "@/constants/whatsappBulk";
import { db } from "@/db/client";
import { makeMediaStorageClient } from "@/features/files/storage";
import { abortableSleep } from "@/features/intercom/intercomHttp";
import { evolutionClientFromEnv } from "../settings";
import { type EngineDeps, runBulkTick } from "./engine";

export async function handleBulkTick(
  deps: EngineDeps,
  budgetMs: number,
  signal: AbortSignal,
  run: typeof runBulkTick = runBulkTick,
): Promise<void> {
  try {
    await run(deps, budgetMs, signal);
  } catch (e) {
    if (!signal.aborted) throw e;
    console.warn("whatsapp bulk: run hit its time limit and was cut short");
  }
}

export async function registerWhatsAppBulkJob(boss: PgBoss): Promise<void> {
  const evo = evolutionClientFromEnv();
  if (evo === null) return;
  const deps: EngineDeps = {
    send: { db, evo, storage: makeMediaStorageClient() },
    now: () => new Date(),
    sleep: abortableSleep,
    random: Math.random,
  };
  await boss.createQueue(PGBOSS_QUEUE_WHATSAPP_BULK_TICK, { policy: "exclusive" });
  await boss.work(PGBOSS_QUEUE_WHATSAPP_BULK_TICK, async () => {
    await handleBulkTick(
      deps,
      WHATSAPP_BULK_TICK_BUDGET_MS,
      AbortSignal.timeout(WHATSAPP_BULK_TICK_TIMEOUT_MS),
    );
  });
  await boss.schedule(PGBOSS_QUEUE_WHATSAPP_BULK_TICK, WHATSAPP_BULK_TICK_CRON);
}
