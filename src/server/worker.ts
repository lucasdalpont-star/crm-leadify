import type { PgBoss as PgBossType } from "pg-boss";
import { env } from "@/config/env";
import { registerReminderWorker } from "@/features/activities/reminders";
import { registerBrevoSyncJob } from "@/features/brevo/job";
import { registerEmailBulkJob } from "@/features/email/bulk/job";
import { registerEmailJobs } from "@/features/email/workerJobs";
import { registerReaperJob } from "@/features/files/reaper";
import { registerImportWorkers } from "@/features/import/registerImportWorkers";
import { registerDealSearchJobs } from "@/features/intercom/dealSearch/job";
import { registerIntercomSyncJob } from "@/features/intercom/job";
import { registerEmailNotificationWorker } from "@/features/notifications/email/job";
import { registerReleaseCheckJob } from "@/features/release/job";
import { registerTelephonySyncJob } from "@/features/telephony/job";
import { registerWhatsAppAvatarJob } from "@/features/whatsapp/avatarJob";
import { registerWhatsAppBulkJob } from "@/features/whatsapp/bulk/job";
import { registerWhatsAppWebhookSyncJob } from "@/features/whatsapp/webhookSyncJob";
import { registerXSyncJob } from "@/features/x-dms/job";
import { setBoss } from "@/jobs/boss";
import { createBoss } from "@/jobs/createBoss";

export async function registerAllJobs(boss: PgBossType): Promise<void> {
  await registerEmailJobs(boss);
  await registerReaperJob(boss);
  await registerImportWorkers(boss);
  await registerEmailNotificationWorker(boss);
  await registerReminderWorker(boss);
  await registerReleaseCheckJob(boss);
  await registerIntercomSyncJob(boss);
  await registerBrevoSyncJob(boss);
  await registerDealSearchJobs(boss);
  await registerXSyncJob(boss);
  await registerWhatsAppBulkJob(boss);
  await registerEmailBulkJob(boss);
  await registerTelephonySyncJob(boss);
  await registerWhatsAppAvatarJob(boss);
  await registerWhatsAppWebhookSyncJob(boss);
}

export async function startWorker(): Promise<PgBossType> {
  const boss = createBoss(env.DATABASE_URL);
  await boss.start();
  setBoss(boss);
  await registerAllJobs(boss);
  console.warn("worker (pg-boss) started");
  return boss;
}
