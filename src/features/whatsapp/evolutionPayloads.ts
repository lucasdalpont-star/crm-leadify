import { WHATSAPP_EVOLUTION_EVENTS, type WhatsAppSendableKind } from "@/constants/whatsapp";

export interface QuotedRef {
  waMessageId: string;
  remoteJid: string;
  fromMe: boolean;
  text: string | null;
}

export interface MediaPayloadInput {
  number: string;
  kind: Exclude<WhatsAppSendableKind, "text" | "voice" | "sticker">;
  base64: string;
  mimetype: string;
  fileName: string;
  caption: string | null;
  quoted: QuotedRef | null;
}

export function webhookConfig(url: string): {
  enabled: true;
  url: string;
  byEvents: false;
  base64: false;
  events: readonly string[];
} {
  return { enabled: true, url, byEvents: false, base64: false, events: WHATSAPP_EVOLUTION_EVENTS };
}

export function quotedPayload(quoted: QuotedRef | null): Record<string, unknown> {
  if (quoted === null) return {};
  return {
    quoted: {
      key: { id: quoted.waMessageId, remoteJid: quoted.remoteJid, fromMe: quoted.fromMe },
      message: { conversation: quoted.text ?? "" },
    },
  };
}

export function textBody(number: string, text: string, quoted: QuotedRef | null): object {
  return { number, text, ...quotedPayload(quoted) };
}

export function mediaBody(input: MediaPayloadInput): object {
  const isGif = input.kind === "gif";
  const mediatype = input.kind === "document" ? "document" : isGif ? "video" : input.kind;
  return {
    number: input.number,
    mediatype,
    mimetype: input.mimetype,
    fileName: input.fileName,
    media: input.base64,
    ...(input.caption === null || input.caption === "" ? {} : { caption: input.caption }),
    ...(isGif ? { gifPlayback: true } : {}),
    ...quotedPayload(input.quoted),
  };
}

export function audioBody(number: string, base64: string, quoted: QuotedRef | null): object {
  return { number, audio: base64, ...quotedPayload(quoted) };
}

export function stickerBody(
  number: string,
  base64: string,
  alreadyWebp: boolean,
  quoted: QuotedRef | null,
): object {
  return {
    number,
    sticker: base64,
    ...(alreadyWebp ? { notConvertSticker: true } : {}),
    ...quotedPayload(quoted),
  };
}

export function reactionBody(
  key: { remoteJid: string; fromMe: boolean; id: string },
  emoji: string,
): object {
  return { key, reaction: emoji };
}
