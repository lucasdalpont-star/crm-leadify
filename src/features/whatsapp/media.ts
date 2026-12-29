import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import {
  WHATSAPP_INBOUND_MEDIA_MAX_BYTES,
  WHATSAPP_MEDIA_KEY_PREFIX,
  type WhatsAppMessageType,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { MediaStorageClient } from "@/features/files/storage";
import { err, ok, type Result } from "@/types/result";
import { publishWhatsAppConversationUpdated } from "./events";
import type { EvolutionClient } from "./evolutionClient";

export interface MediaJob {
  accountId: string;
  instanceName: string;
  conversationId: string;
  messageId: string;
  waMessageId: string;
  type: WhatsAppMessageType;
  mime: string | null;
  name: string | null;
  declaredSize: number | null;
  inlineBase64: string | null;
}

export const MEDIA_TOO_LARGE_NOTE = "Arquivo maior que o limite de 64 MB";
export const MEDIA_FAILED_NOTE = "Não foi possível baixar a mídia";
const DATA_URL_PREFIX = /^data:[^;,]*(;[^,]*)?,/;
const FALLBACK_MIME = "application/octet-stream";

export function mediaKeyFor(accountId: string, messageId: string): string {
  return `${WHATSAPP_MEDIA_KEY_PREFIX}/${accountId}/${messageId}`;
}

export function mediaHash(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function decodeBase64(raw: string): Buffer {
  return Buffer.from(raw.replace(DATA_URL_PREFIX, ""), "base64");
}

async function fetchBytes(
  evo: EvolutionClient,
  job: MediaJob,
  signal: AbortSignal,
): Promise<Result<{ bytes: Buffer; mime: string | null; name: string | null }, AppError>> {
  if (job.inlineBase64 !== null)
    return ok({ bytes: decodeBase64(job.inlineBase64), mime: job.mime, name: job.name });
  const downloaded = await evo.getBase64FromMediaMessage(
    { instanceName: job.instanceName, waMessageId: job.waMessageId },
    signal,
  );
  if (!downloaded.ok) return downloaded;
  return ok({
    bytes: decodeBase64(downloaded.value.base64),
    mime: downloaded.value.mimetype ?? job.mime,
    name: downloaded.value.fileName ?? job.name,
  });
}

async function markFailed(db: Db, job: MediaJob, note: string, signal: AbortSignal): Promise<void> {
  await db.execute(sql`UPDATE whatsapp_messages SET error = ${note}
    WHERE id = ${job.messageId}::uuid AND media_key IS NULL`);
  signal.throwIfAborted();
}

export async function storeInboundMedia(
  deps: { db: Db; storage: MediaStorageClient; evo: EvolutionClient },
  job: MediaJob,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const { db } = deps;
  if (job.declaredSize !== null && job.declaredSize > WHATSAPP_INBOUND_MEDIA_MAX_BYTES) {
    await markFailed(db, job, MEDIA_TOO_LARGE_NOTE, signal);
    return err(new AppError(ERROR_IDS.WA_MEDIA_TOO_LARGE, "inbound media too large", {}));
  }
  const fetched = await fetchBytes(deps.evo, job, signal);
  if (!fetched.ok) {
    await markFailed(db, job, MEDIA_FAILED_NOTE, signal);
    return fetched;
  }
  const { bytes, mime, name } = fetched.value;
  if (bytes.length === 0 || bytes.length > WHATSAPP_INBOUND_MEDIA_MAX_BYTES) {
    const tooLarge = bytes.length > 0;
    await markFailed(db, job, tooLarge ? MEDIA_TOO_LARGE_NOTE : MEDIA_FAILED_NOTE, signal);
    return err(
      new AppError(
        tooLarge ? ERROR_IDS.WA_MEDIA_TOO_LARGE : ERROR_IDS.WA_MEDIA_FAILED,
        "inbound media rejected",
        { size: bytes.length },
      ),
    );
  }
  const key = mediaKeyFor(job.accountId, job.messageId);
  const contentType = mime ?? FALLBACK_MIME;
  const stored = await deps.storage.putObject(key, bytes, contentType, signal);
  if (!stored.ok) {
    await markFailed(db, job, MEDIA_FAILED_NOTE, signal);
    return stored;
  }
  await db.execute(sql`UPDATE whatsapp_messages SET media_key = ${key}, media_mime = ${contentType},
      media_size = ${bytes.length}, media_sha256 = ${mediaHash(bytes)}, media_name = COALESCE(${name}, media_name), error = NULL
    WHERE id = ${job.messageId}::uuid`);
  signal.throwIfAborted();
  await publishWhatsAppConversationUpdated(db, job.conversationId, null, signal);
  return ok(undefined);
}
