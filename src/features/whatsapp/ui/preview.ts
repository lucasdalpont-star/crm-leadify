import { WHATSAPP_MEDIA_PLACEHOLDERS, type WhatsAppMessageType } from "@/constants/whatsapp";

const BY_PLACEHOLDER = new Map<string, WhatsAppMessageType>(
  Object.entries(WHATSAPP_MEDIA_PLACEHOLDERS).map(([type, label]) => [
    label,
    type as WhatsAppMessageType,
  ]),
);

export function previewType(preview: string | null): WhatsAppMessageType | null {
  if (preview === null) return null;
  return BY_PLACEHOLDER.get(preview.trim()) ?? null;
}

export function previewText(preview: string | null, emptyLabel: string): string {
  if (preview === null || preview.trim() === "") return emptyLabel;
  return preview.replace(/\s+/g, " ").trim();
}
