import type { PgBoss } from "pg-boss";
import { PGBOSS_QUEUE_WHATSAPP_WEBHOOK_SYNC } from "@/constants/jobNames";
import { WHATSAPP_BULK_TICK_TIMEOUT_MS } from "@/constants/whatsappBulk";
import { db } from "@/db/client";
import { evolutionClientFromEnv, webhookUrlFor } from "./settings";
import { syncWhatsAppWebhooks } from "./webhookSync";

export async function registerWhatsAppWebhookSyncJob(boss: PgBoss): Promise<void> {
  const evo = evolutionClientFromEnv();
  if (evo === null) return;
  await boss.createQueue(PGBOSS_QUEUE_WHATSAPP_WEBHOOK_SYNC, { policy: "exclusive" });
  await boss.work(PGBOSS_QUEUE_WHATSAPP_WEBHOOK_SYNC, async () => {
    await syncWhatsAppWebhooks(
      { db, evo, webhookUrlFor },
      AbortSignal.timeout(WHATSAPP_BULK_TICK_TIMEOUT_MS),
    );
  });
  await boss.send(PGBOSS_QUEUE_WHATSAPP_WEBHOOK_SYNC, {});
}
