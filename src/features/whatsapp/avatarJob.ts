import type { PgBoss } from "pg-boss";
import { PGBOSS_QUEUE_WHATSAPP_AVATARS } from "@/constants/jobNames";
import { WHATSAPP_AVATAR_CRON, WHATSAPP_AVATAR_TICK_TIMEOUT_MS } from "@/constants/whatsapp";
import { db } from "@/db/client";
import { makeMediaStorageClient } from "@/features/files/storage";
import { abortableSleep } from "@/features/intercom/intercomHttp";
import { downloadProfilePicture } from "./avatarDownload";
import { type AvatarSyncDeps, syncWhatsAppAvatars } from "./avatarSync";
import { evolutionClientFromEnv } from "./settings";

export async function registerWhatsAppAvatarJob(boss: PgBoss): Promise<void> {
  const evo = evolutionClientFromEnv();
  if (evo === null) return;
  const deps: AvatarSyncDeps = {
    db,
    evo,
    storage: makeMediaStorageClient(),
    download: downloadProfilePicture,
    sleep: abortableSleep,
  };
  await boss.createQueue(PGBOSS_QUEUE_WHATSAPP_AVATARS, { policy: "exclusive" });
  await boss.work(PGBOSS_QUEUE_WHATSAPP_AVATARS, async () => {
    await syncWhatsAppAvatars(deps, AbortSignal.timeout(WHATSAPP_AVATAR_TICK_TIMEOUT_MS));
  });
  await boss.schedule(PGBOSS_QUEUE_WHATSAPP_AVATARS, WHATSAPP_AVATAR_CRON);
}
