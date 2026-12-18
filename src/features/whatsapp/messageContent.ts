import type { WhatsAppMessageType } from "@/constants/whatsapp";

export type Json = Record<string, unknown>;

export interface MessageContent {
  type: WhatsAppMessageType;
  text: string | null;
  mediaMime: string | null;
  mediaName: string | null;
  mediaSize: number | null;
  mediaSeconds: number | null;
  latitude: number | null;
  longitude: number | null;
  quotedWaMessageId: string | null;
  reactionEmoji: string | null;
  hasMedia: boolean;
}

export function asRecord(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)))
    return Number(value);
  const long = asRecord(value);
  if (long !== null && typeof long.low === "number") return long.low;
  return null;
}

const WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
  "editedMessage",
  "lottieStickerMessage",
] as const;

const MAX_UNWRAP_DEPTH = 6;

export function unwrapMessage(message: Json): Json {
  let current = message;
  for (let depth = 0; depth < MAX_UNWRAP_DEPTH; depth++) {
    const wrapper = WRAPPERS.find((name) => asRecord(current[name]) !== null);
    if (wrapper === undefined) return current;
    const inner = asRecord(asRecord(current[wrapper])?.message);
    if (inner === null) return current;
    current = inner;
  }
  return current;
}

const BLANK: MessageContent = {
  type: "unsupported",
  text: null,
  mediaMime: null,
  mediaName: null,
  mediaSize: null,
  mediaSeconds: null,
  latitude: null,
  longitude: null,
  quotedWaMessageId: null,
  reactionEmoji: null,
  hasMedia: false,
};

const IGNORED_ONLY_KEYS = new Set([
  "senderKeyDistributionMessage",
  "messageContextInfo",
  "protocolMessage",
  "messageStubType",
]);

function quotedFrom(node: Json | null): string | null {
  return asString(asRecord(node?.contextInfo)?.stanzaId);
}

function mediaFields(
  node: Json,
): Pick<MessageContent, "mediaMime" | "mediaName" | "mediaSize" | "mediaSeconds" | "hasMedia"> {
  return {
    mediaMime: asString(node.mimetype),
    mediaName: asString(node.fileName) ?? asString(node.title),
    mediaSize: asNumber(node.fileLength),
    mediaSeconds: asNumber(node.seconds),
    hasMedia: true,
  };
}

function vcardNames(node: Json): string | null {
  const contacts = Array.isArray(node.contacts) ? node.contacts : [];
  const names = contacts
    .map((c) => asString(asRecord(c)?.displayName))
    .filter((n): n is string => n !== null);
  return names.length === 0 ? null : names.join(", ");
}

function interactiveText(message: Json): string | null {
  const buttons = asRecord(message.buttonsResponseMessage);
  const list = asRecord(message.listResponseMessage);
  const template = asRecord(message.templateButtonReplyMessage);
  return (
    asString(buttons?.selectedDisplayText) ??
    asString(list?.title) ??
    asString(template?.selectedDisplayText)
  );
}

function fallbackText(message: Json): string | null {
  const poll = asRecord(message.pollCreationMessage) ?? asRecord(message.pollCreationMessageV3);
  if (poll !== null) return asString(poll.name);
  for (const value of Object.values(message)) {
    const node = asRecord(value);
    const text = asString(node?.caption) ?? asString(node?.text) ?? asString(node?.name);
    if (text !== null) return text;
  }
  return null;
}

export function isProtocolOnly(raw: Json): boolean {
  const keys = Object.keys(raw);
  return keys.length === 0 || keys.every((k) => IGNORED_ONLY_KEYS.has(k));
}

function textContent(message: Json): MessageContent | null {
  const conversation = asString(message.conversation);
  if (conversation !== null) return { ...BLANK, type: "text", text: conversation };
  const extended = asRecord(message.extendedTextMessage);
  if (extended === null) return null;
  return {
    ...BLANK,
    type: "text",
    text: asString(extended.text),
    quotedWaMessageId: quotedFrom(extended),
  };
}

function mediaContent(message: Json): MessageContent | null {
  const image = asRecord(message.imageMessage);
  if (image !== null)
    return {
      ...BLANK,
      ...mediaFields(image),
      type: "image",
      text: asString(image.caption),
      quotedWaMessageId: quotedFrom(image),
    };
  const video = asRecord(message.videoMessage) ?? asRecord(message.ptvMessage);
  if (video !== null)
    return {
      ...BLANK,
      ...mediaFields(video),
      type: video.gifPlayback === true ? "gif" : "video",
      text: asString(video.caption),
      quotedWaMessageId: quotedFrom(video),
    };
  const audio = asRecord(message.audioMessage);
  if (audio !== null)
    return {
      ...BLANK,
      ...mediaFields(audio),
      type: audio.ptt === true ? "voice" : "audio",
      quotedWaMessageId: quotedFrom(audio),
    };
  const document = asRecord(message.documentMessage);
  if (document !== null)
    return {
      ...BLANK,
      ...mediaFields(document),
      type: "document",
      text: asString(document.caption),
      quotedWaMessageId: quotedFrom(document),
    };
  const sticker = asRecord(message.stickerMessage);
  if (sticker !== null)
    return {
      ...BLANK,
      ...mediaFields(sticker),
      type: "sticker",
      quotedWaMessageId: quotedFrom(sticker),
    };
  return null;
}

function otherContent(message: Json): MessageContent | null {
  const location = asRecord(message.locationMessage) ?? asRecord(message.liveLocationMessage);
  if (location !== null)
    return {
      ...BLANK,
      type: "location",
      latitude: asNumber(location.degreesLatitude),
      longitude: asNumber(location.degreesLongitude),
      text:
        [asString(location.name), asString(location.address)]
          .filter((p): p is string => p !== null)
          .join(" - ") || null,
      quotedWaMessageId: quotedFrom(location),
    };
  const contact = asRecord(message.contactMessage);
  if (contact !== null) return { ...BLANK, type: "contact", text: asString(contact.displayName) };
  const contacts = asRecord(message.contactsArrayMessage);
  if (contacts !== null) return { ...BLANK, type: "contact", text: vcardNames(contacts) };
  const reaction = asRecord(message.reactionMessage);
  if (reaction !== null)
    return {
      ...BLANK,
      type: "reaction",
      reactionEmoji: asString(reaction.text),
      quotedWaMessageId: asString(asRecord(reaction.key)?.id),
    };
  const interactive = interactiveText(message);
  if (interactive !== null) return { ...BLANK, type: "text", text: interactive };
  return null;
}

export function extractContent(raw: Json): MessageContent {
  const message = unwrapMessage(raw);
  return (
    textContent(message) ??
    mediaContent(message) ??
    otherContent(message) ?? { ...BLANK, text: fallbackText(message) }
  );
}
