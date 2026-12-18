import { z } from "zod";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import { WHATSAPP_OUTBOUND_MAX_BYTES, WHATSAPP_SENDABLE_KINDS } from "@/constants/whatsapp";
import { err, ok, type Result } from "@/types/result";
import { whatsAppInputInvalid } from "./access";
import type { WhatsAppSendInput } from "./types";

const fieldsSchema = z.object({
  conversationId: z.uuid(),
  kind: z.enum(WHATSAPP_SENDABLE_KINDS),
  text: z.string().max(5000).nullable(),
  quotedMessageId: z.uuid().nullable(),
});

const DEFAULT_FILE_NAME = "arquivo";
const DEFAULT_MIME = "application/octet-stream";

function textField(form: FormData, name: string): string | null {
  const value = form.get(name);
  return typeof value === "string" && value !== "" ? value : null;
}

export async function parseSendForm(form: FormData): Promise<Result<WhatsAppSendInput, AppError>> {
  const fields = fieldsSchema.safeParse({
    conversationId: textField(form, "conversationId"),
    kind: textField(form, "kind") ?? "text",
    text: textField(form, "text"),
    quotedMessageId: textField(form, "quotedMessageId"),
  });
  if (!fields.success) return err(whatsAppInputInvalid("invalid send form"));
  const entry = form.get("file");
  const file = entry instanceof File && entry.size > 0 ? entry : null;
  if (file !== null && fields.data.kind !== "text") {
    const max = WHATSAPP_OUTBOUND_MAX_BYTES[fields.data.kind];
    if (file.size > max)
      return err(new AppError(ERROR_IDS.WA_MEDIA_TOO_LARGE, "file too large", { max }));
  }
  return ok({
    ...fields.data,
    file:
      file === null
        ? null
        : {
            bytes: Buffer.from(await file.arrayBuffer()),
            mime: file.type === "" ? DEFAULT_MIME : file.type,
            name: file.name === "" ? DEFAULT_FILE_NAME : file.name,
          },
  });
}

const STATUS_BY_ERROR: Record<string, number> = {
  [ERROR_IDS.WA_ACCOUNT_NOT_FOUND]: 404,
  [ERROR_IDS.WA_INPUT_INVALID]: 400,
  [ERROR_IDS.WA_NOT_CONNECTED]: 409,
  [ERROR_IDS.WA_MEDIA_TOO_LARGE]: 413,
  [ERROR_IDS.WA_DISABLED]: 503,
};

export function httpStatusFor(error: AppError): number {
  return STATUS_BY_ERROR[error.id] ?? 500;
}
