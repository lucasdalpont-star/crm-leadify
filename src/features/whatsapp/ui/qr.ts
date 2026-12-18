import { WHATSAPP_QR_TTL_MS } from "@/constants/whatsapp";

const MS_PER_SECOND = 1000;
const DEFAULT_DATA_URL_PREFIX = "data:image/png;base64,";

export function qrImageSrc(base64: string): string {
  return base64.startsWith("data:") ? base64 : `${DEFAULT_DATA_URL_PREFIX}${base64}`;
}

export function qrSecondsLeft(
  issuedAt: number,
  now: number,
  ttlMs: number = WHATSAPP_QR_TTL_MS,
): number {
  return Math.max(0, Math.ceil((issuedAt + ttlMs - now) / MS_PER_SECOND));
}
