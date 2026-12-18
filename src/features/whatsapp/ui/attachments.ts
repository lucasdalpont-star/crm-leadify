import { WHATSAPP_OUTBOUND_MAX_BYTES, type WhatsAppSendableKind } from "@/constants/whatsapp";
import { formatFileSize } from "./format";
import { WA_STRINGS } from "./strings";

export type AttachmentKind = Exclude<WhatsAppSendableKind, "text">;

const GIF_MIME = "image/gif";

export function kindForFile(file: Pick<File, "type" | "name">): AttachmentKind {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (mime === GIF_MIME || name.endsWith(".gif")) return "gif";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}

export function maxBytesFor(kind: AttachmentKind): number {
  return WHATSAPP_OUTBOUND_MAX_BYTES[kind];
}

export function validateAttachment(file: Pick<File, "size">, kind: AttachmentKind): string | null {
  if (file.size === 0) return WA_STRINGS.attachmentEmpty;
  const max = maxBytesFor(kind);
  if (file.size > max) return WA_STRINGS.attachmentTooLarge(formatFileSize(max));
  return null;
}

export function canCaption(kind: AttachmentKind): boolean {
  return kind === "image" || kind === "video" || kind === "gif" || kind === "document";
}
