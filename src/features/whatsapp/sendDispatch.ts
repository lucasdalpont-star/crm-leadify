import type { AppError } from "@/constants/errorIds";
import { WHATSAPP_STICKER_MIME, type WhatsAppSendableKind } from "@/constants/whatsapp";
import type { Result } from "@/types/result";
import type { EvolutionClient, SentMessage } from "./evolutionClient";
import type { QuotedRef } from "./evolutionPayloads";

export interface DispatchInput {
  instanceName: string;
  number: string;
  kind: WhatsAppSendableKind;
  text: string | null;
  file: { bytes: Buffer; mime: string; name: string } | null;
  quoted: QuotedRef | null;
}

export function dispatchSend(
  evo: EvolutionClient,
  input: DispatchInput,
  signal: AbortSignal,
): Promise<Result<SentMessage, AppError>> {
  const { instanceName, number, quoted } = input;
  const caption = input.text?.trim() ?? "";
  if (input.kind === "text" || input.file === null)
    return evo.sendText({ instanceName, number, text: caption, quoted }, signal);
  const base64 = input.file.bytes.toString("base64");
  if (input.kind === "voice")
    return evo.sendAudio({ instanceName, number, base64, quoted }, signal);
  if (input.kind === "sticker")
    return evo.sendSticker(
      {
        instanceName,
        number,
        base64,
        alreadyWebp: input.file.mime === WHATSAPP_STICKER_MIME,
        quoted,
      },
      signal,
    );
  return evo.sendMedia(
    {
      instanceName,
      media: {
        number,
        kind: input.kind,
        base64,
        mimetype: input.file.mime,
        fileName: input.file.name,
        caption: caption === "" ? null : caption,
        quoted,
      },
    },
    signal,
  );
}
