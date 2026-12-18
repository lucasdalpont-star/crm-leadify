import type { AppError } from "@/constants/errorIds";
import {
  WHATSAPP_OUTBOUND_MAX_BYTES,
  WHATSAPP_TEXT_MAX,
  type WhatsAppSendableKind,
} from "@/constants/whatsapp";
import { err, ok, type Result } from "@/types/result";
import { whatsAppInputInvalid } from "./access";
import type { WhatsAppSendInput } from "./types";

const MIME_PREFIX: Partial<Record<WhatsAppSendableKind, string>> = {
  image: "image/",
  video: "video/",
  gif: "video/",
  audio: "audio/",
  voice: "audio/",
  sticker: "image/",
};

export function validateSendInput(input: WhatsAppSendInput): Result<void, AppError> {
  const text = input.text?.trim() ?? "";
  if (text.length > WHATSAPP_TEXT_MAX)
    return err(whatsAppInputInvalid("text too long", { max: WHATSAPP_TEXT_MAX }));
  if (input.kind === "text") {
    if (input.file !== null) return err(whatsAppInputInvalid("text message cannot carry a file"));
    return text === "" ? err(whatsAppInputInvalid("text is empty")) : ok(undefined);
  }
  if (input.file === null) return err(whatsAppInputInvalid("file is required for this kind"));
  const max = WHATSAPP_OUTBOUND_MAX_BYTES[input.kind];
  if (input.file.bytes.length === 0) return err(whatsAppInputInvalid("file is empty"));
  if (input.file.bytes.length > max)
    return err(whatsAppInputInvalid("file too large", { max, kind: input.kind }));
  const prefix = MIME_PREFIX[input.kind];
  if (prefix !== undefined && !input.file.mime.toLowerCase().startsWith(prefix))
    return err(whatsAppInputInvalid("file type does not match the kind", { kind: input.kind }));
  return ok(undefined);
}
