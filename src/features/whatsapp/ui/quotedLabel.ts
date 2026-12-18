import { WHATSAPP_MEDIA_PLACEHOLDERS } from "@/constants/whatsapp";
import type { WhatsAppQuotedMessage } from "../types";
import { WA_STRINGS } from "./strings";

export function quotedPreview(quoted: Pick<WhatsAppQuotedMessage, "type" | "text">): string {
  const text = quoted.text?.trim() ?? "";
  if (text !== "") return text;
  return WHATSAPP_MEDIA_PLACEHOLDERS[quoted.type] ?? WA_STRINGS.quotedMissing;
}

export function messagePreview(message: { type: string; text: string | null }): string {
  const text = message.text?.trim() ?? "";
  if (text !== "") return text;
  return message.type === "text" ? "" : (WHATSAPP_MEDIA_PLACEHOLDERS[message.type] ?? "");
}
