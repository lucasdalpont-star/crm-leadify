import type { WhatsAppSendableKind } from "@/constants/whatsapp";
import type { WhatsAppSendResult } from "../types";
import { WA_STRINGS } from "./strings";

export const WHATSAPP_SEND_ENDPOINT = "/api/whatsapp/send";
const CSRF_HEADER = "x-csrf-token";
const HTTP_UNAUTHORIZED = 401;
const HTTP_RATE_LIMITED = 429;

export interface SendPayload {
  conversationId: string;
  kind: WhatsAppSendableKind;
  text: string | null;
  quotedMessageId: string | null;
  file: File | null;
}

export type SendOutcome = { ok: true; value: WhatsAppSendResult } | { ok: false; message: string };

const ERROR_BY_ID: Record<string, string> = {
  E_WA_005: WA_STRINGS.sendErrors.invalid,
  E_WA_006: WA_STRINGS.sendErrors.invalid,
  E_WA_008: WA_STRINGS.sendErrors.disabled,
  E_WA_009: WA_STRINGS.sendErrors.notConnected,
  E_WA_010: WA_STRINGS.sendErrors.tooLarge,
};

export function sendErrorMessage(status: number, errorId: string | null): string {
  if (status === HTTP_UNAUTHORIZED) return WA_STRINGS.sendErrors.unauthorized;
  if (status === HTTP_RATE_LIMITED) return WA_STRINGS.sendErrors.rateLimited;
  if (errorId === "csrf") return WA_STRINGS.sendErrors.csrf;
  if (errorId === "disabled") return WA_STRINGS.sendErrors.disabled;
  if (errorId !== null && ERROR_BY_ID[errorId] !== undefined) return ERROR_BY_ID[errorId];
  return WA_STRINGS.sendErrors.unknown;
}

export function buildSendForm(payload: SendPayload): FormData {
  const form = new FormData();
  form.set("conversationId", payload.conversationId);
  form.set("kind", payload.kind);
  if (payload.text !== null && payload.text !== "") form.set("text", payload.text);
  if (payload.quotedMessageId !== null) form.set("quotedMessageId", payload.quotedMessageId);
  if (payload.file !== null) form.set("file", payload.file, payload.file.name);
  return form;
}

async function readErrorId(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "error" in body) {
      const id = body.error;
      return typeof id === "string" ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function postWhatsAppMessage(
  payload: SendPayload,
  csrfToken: string | null,
  doFetch: typeof fetch = fetch,
): Promise<SendOutcome> {
  try {
    const response = await doFetch(WHATSAPP_SEND_ENDPOINT, {
      method: "POST",
      headers: csrfToken === null ? {} : { [CSRF_HEADER]: csrfToken },
      body: buildSendForm(payload),
      credentials: "same-origin",
    });
    if (!response.ok)
      return { ok: false, message: sendErrorMessage(response.status, await readErrorId(response)) };
    const value = (await response.json()) as WhatsAppSendResult;
    return { ok: true, value };
  } catch {
    return { ok: false, message: WA_STRINGS.sendErrors.network };
  }
}
