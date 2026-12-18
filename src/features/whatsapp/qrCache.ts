import { WHATSAPP_QR_TTL_MS } from "@/constants/whatsapp";

const REGISTRY_KEY = Symbol.for("leadify.whatsapp.qr");

interface CachedQr {
  base64: string;
  at: number;
}

function registry(): Map<string, CachedQr> {
  const holder = globalThis as { [REGISTRY_KEY]?: Map<string, CachedQr> };
  holder[REGISTRY_KEY] ??= new Map();
  return holder[REGISTRY_KEY];
}

export function rememberQr(accountId: string, base64: string, now: number = Date.now()): void {
  registry().set(accountId, { base64, at: now });
}

export function latestQr(accountId: string, now: number = Date.now()): string | null {
  const cached = registry().get(accountId);
  if (cached === undefined) return null;
  if (now - cached.at > WHATSAPP_QR_TTL_MS) {
    registry().delete(accountId);
    return null;
  }
  return cached.base64;
}

export function forgetQr(accountId: string): void {
  registry().delete(accountId);
}
