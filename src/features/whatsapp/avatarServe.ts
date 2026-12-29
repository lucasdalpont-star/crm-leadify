import { sql } from "drizzle-orm";
import { WHATSAPP_AVATAR_CACHE_SECONDS } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { MediaStorageClient } from "@/features/files/storage";
import { memberOf } from "./access";
import { sniffImageMime } from "./avatarDownload";
import { avatarKeyFor } from "./avatarKey";

const notFound = (): Response => new Response("Not found", { status: 404 });

export async function serveAvatar(
  deps: { db: Db; storage: MediaStorageClient },
  actorId: string,
  conversationId: string,
  signal: AbortSignal,
): Promise<Response> {
  signal.throwIfAborted();
  const rows = await deps.db.execute(sql`SELECT c.account_id FROM whatsapp_conversations c
    WHERE c.id = ${conversationId}::uuid AND c.contact_avatar_url IS NOT NULL
      AND ${memberOf(actorId, sql`c.account_id`)}`);
  signal.throwIfAborted();
  const row = rows.rows[0] as { account_id: string } | undefined;
  if (row === undefined) return notFound();
  const stored = await deps.storage.getObjectBytes(
    avatarKeyFor(row.account_id, conversationId),
    signal,
  );
  if (!stored.ok) return notFound();
  const mime = sniffImageMime(stored.value);
  if (mime === null) return notFound();
  return new Response(new Uint8Array(stored.value), {
    headers: {
      "content-type": mime,
      "cache-control": `private, max-age=${WHATSAPP_AVATAR_CACHE_SECONDS}`,
    },
  });
}
