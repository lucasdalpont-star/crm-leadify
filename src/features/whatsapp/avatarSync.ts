import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  WHATSAPP_AVATAR_BATCH_SIZE,
  WHATSAPP_AVATAR_PAUSE_MS,
  WHATSAPP_AVATAR_REFRESH_SECONDS,
  WHATSAPP_AVATAR_RETRY_SECONDS,
  WHATSAPP_AVATAR_URL_PREFIX,
  WHATSAPP_LID_JID_SUFFIX,
  WHATSAPP_USER_JID_SUFFIX,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { MediaStorageClient } from "@/features/files/storage";
import type { AvatarImage } from "./avatarDownload";
import { avatarKeyFor } from "./avatarKey";
import { publishWhatsAppConversationUpdated } from "./events";
import type { EvolutionClient } from "./evolutionClient";

export interface AvatarSyncDeps {
  db: Db;
  evo: EvolutionClient;
  storage: MediaStorageClient;
  download: (url: string, signal: AbortSignal) => Promise<AvatarImage | null>;
  sleep: (ms: number, signal: AbortSignal) => Promise<void>;
}

interface DueConversation {
  id: string;
  account_id: string;
  instance_name: string;
  remote_jid: string;
  url: string | null;
}

const VERSION_LENGTH = 16;

async function dueConversations(db: Db, signal: AbortSignal): Promise<DueConversation[]> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT c.id, c.account_id, a.instance_name, c.remote_jid,
      c.contact_avatar_url AS url
    FROM whatsapp_conversations c JOIN whatsapp_accounts a ON a.id = c.account_id
    WHERE a.status = 'connected' AND NOT c.is_group
      AND (c.remote_jid LIKE ${`%${WHATSAPP_USER_JID_SUFFIX}`}
        OR c.remote_jid LIKE ${`%${WHATSAPP_LID_JID_SUFFIX}`})
      AND (c.contact_avatar_checked_at IS NULL OR c.contact_avatar_checked_at
        < now() - make_interval(secs => ${WHATSAPP_AVATAR_REFRESH_SECONDS}))
    ORDER BY c.contact_avatar_checked_at ASC NULLS FIRST, c.last_message_at DESC NULLS LAST
    LIMIT ${WHATSAPP_AVATAR_BATCH_SIZE}`);
  signal.throwIfAborted();
  return rows.rows as unknown as DueConversation[];
}

async function retryLater(db: Db, id: string, signal: AbortSignal): Promise<void> {
  const age = WHATSAPP_AVATAR_REFRESH_SECONDS - WHATSAPP_AVATAR_RETRY_SECONDS;
  await db.execute(sql`UPDATE whatsapp_conversations
    SET contact_avatar_checked_at = now() - make_interval(secs => ${age})
    WHERE id = ${id}::uuid`);
  signal.throwIfAborted();
}

async function save(
  db: Db,
  conversation: DueConversation,
  url: string | null,
  signal: AbortSignal,
): Promise<void> {
  await db.execute(sql`UPDATE whatsapp_conversations
    SET contact_avatar_url = ${url}, contact_avatar_checked_at = now()
    WHERE id = ${conversation.id}::uuid`);
  signal.throwIfAborted();
  if (url !== conversation.url)
    await publishWhatsAppConversationUpdated(db, conversation.id, null, signal);
}

async function syncOne(
  deps: AvatarSyncDeps,
  conversation: DueConversation,
  signal: AbortSignal,
): Promise<void> {
  const { db, storage } = deps;
  const picture = await deps.evo.fetchProfilePicture(
    { instanceName: conversation.instance_name, number: conversation.remote_jid },
    signal,
  );
  if (!picture.ok) return retryLater(db, conversation.id, signal);
  const key = avatarKeyFor(conversation.account_id, conversation.id);
  if (picture.value === null) {
    if (conversation.url !== null) {
      const removed = await storage.deleteObject(key, signal);
      if (!removed.ok) return retryLater(db, conversation.id, signal);
    }
    return save(db, conversation, null, signal);
  }
  const image = await deps.download(picture.value, signal);
  if (image === null) return retryLater(db, conversation.id, signal);
  const version = createHash("sha256").update(image.bytes).digest("hex").slice(0, VERSION_LENGTH);
  const url = `${WHATSAPP_AVATAR_URL_PREFIX}${conversation.id}?v=${version}`;
  if (url !== conversation.url) {
    const stored = await storage.putObject(key, image.bytes, image.mime, signal);
    if (!stored.ok) return retryLater(db, conversation.id, signal);
  }
  return save(db, conversation, url, signal);
}

export async function syncWhatsAppAvatars(
  deps: AvatarSyncDeps,
  signal: AbortSignal,
): Promise<void> {
  const due = await dueConversations(deps.db, signal);
  for (const [index, conversation] of due.entries()) {
    if (index > 0) await deps.sleep(WHATSAPP_AVATAR_PAUSE_MS, signal);
    signal.throwIfAborted();
    try {
      await syncOne(deps, conversation, signal);
    } catch (e) {
      signal.throwIfAborted();
      console.error("[whatsapp/avatar] sync failed:", e instanceof Error ? e.name : "unknown");
      await retryLater(deps.db, conversation.id, signal);
    }
  }
}
