import {
  WHATSAPP_AVATAR_DOWNLOAD_TIMEOUT_MS,
  WHATSAPP_AVATAR_HOST_SUFFIX,
  WHATSAPP_AVATAR_MAX_BYTES,
} from "@/constants/whatsapp";
import type { FetchLike } from "./evolutionHttp";

export interface AvatarImage {
  bytes: Buffer;
  mime: string;
}

export function sniffImageMime(bytes: Buffer): string | null {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  const isWebp =
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP";
  return isWebp ? "image/webp" : null;
}

function isWhatsAppPictureUrl(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const url = new URL(raw);
  return url.protocol === "https:" && url.hostname.endsWith(WHATSAPP_AVATAR_HOST_SUFFIX);
}

export async function downloadProfilePicture(
  url: string,
  signal: AbortSignal,
  doFetch: FetchLike = (input, init) => fetch(input, init),
): Promise<AvatarImage | null> {
  signal.throwIfAborted();
  if (!isWhatsAppPictureUrl(url)) return null;
  try {
    const res = await doFetch(url, {
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(WHATSAPP_AVATAR_DOWNLOAD_TIMEOUT_MS)]),
    });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") ?? 0) > WHATSAPP_AVATAR_MAX_BYTES) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > WHATSAPP_AVATAR_MAX_BYTES) return null;
    const mime = sniffImageMime(bytes);
    return mime === null ? null : { bytes, mime };
  } catch {
    signal.throwIfAborted();
    return null;
  }
}
