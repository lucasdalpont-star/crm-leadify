export const WHATSAPP_ACCOUNT_STATUS = [
  "disconnected",
  "connecting",
  "connected",
  "error",
] as const;
export const WHATSAPP_MESSAGE_DIRECTION = ["inbound", "outbound"] as const;
export const WHATSAPP_MESSAGE_TYPE = [
  "text",
  "image",
  "video",
  "gif",
  "audio",
  "voice",
  "document",
  "sticker",
  "location",
  "contact",
  "reaction",
  "unsupported",
] as const;
export const WHATSAPP_MESSAGE_STATUS = ["pending", "sent", "delivered", "read", "failed"] as const;

export type WhatsAppAccountStatus = (typeof WHATSAPP_ACCOUNT_STATUS)[number];
export type WhatsAppMessageDirection = (typeof WHATSAPP_MESSAGE_DIRECTION)[number];
export type WhatsAppMessageType = (typeof WHATSAPP_MESSAGE_TYPE)[number];
export type WhatsAppMessageStatus = (typeof WHATSAPP_MESSAGE_STATUS)[number];

export const WHATSAPP_EVOLUTION_EVENTS = [
  "MESSAGES_UPSERT",
  "MESSAGES_UPDATE",
  "MESSAGES_EDITED",
  "MESSAGES_DELETE",
  "CONNECTION_UPDATE",
  "QRCODE_UPDATED",
  "SEND_MESSAGE",
] as const;
export const WHATSAPP_INTEGRATION = "WHATSAPP-BAILEYS";
export const WHATSAPP_DEFAULT_INSTANCE_PREFIX = "leadify";
export const WHATSAPP_SECRET_BYTES = 24;
export const WHATSAPP_EVOLUTION_TIMEOUT_MS = 30_000;
export const WHATSAPP_EVOLUTION_MEDIA_TIMEOUT_MS = 120_000;
export const WHATSAPP_WEBHOOK_TIMEOUT_MS = 120_000;
export const WHATSAPP_READ_TIMEOUT_MS = 15_000;
export const WHATSAPP_SEND_TIMEOUT_MS = 150_000;
export const WHATSAPP_LIST_PAGE_SIZE = 50;
export const WHATSAPP_MESSAGES_PAGE_SIZE = 50;
export const WHATSAPP_DEAL_CONVERSATION_LIMIT = 20;
export const WHATSAPP_SNIPPET_LENGTH = 140;
export const WHATSAPP_TEXT_MAX = 4096;
export const WHATSAPP_INBOUND_MEDIA_MAX_BYTES = 64 * 1024 * 1024;
export const WHATSAPP_OUTBOUND_MAX_BYTES = {
  image: 16 * 1024 * 1024,
  video: 64 * 1024 * 1024,
  gif: 16 * 1024 * 1024,
  audio: 16 * 1024 * 1024,
  voice: 16 * 1024 * 1024,
  document: 100 * 1024 * 1024,
  sticker: 1024 * 1024,
} as const;
export const WHATSAPP_SENDABLE_KINDS = [
  "text",
  "image",
  "video",
  "gif",
  "audio",
  "voice",
  "document",
  "sticker",
] as const;
export type WhatsAppSendableKind = (typeof WHATSAPP_SENDABLE_KINDS)[number];
export const WHATSAPP_MEDIA_KEY_PREFIX = "whatsapp";
export const WHATSAPP_MEDIA_URL_PREFIX = "/api/whatsapp/media/";
export const WHATSAPP_QR_TTL_MS = 120_000;
export const WHATSAPP_PHONE_MIN_DIGITS = 8;
export const WHATSAPP_PHONE_MAX_DIGITS = 15;
export const WHATSAPP_BRAZIL_DDI = "55";
export const WHATSAPP_PERSON_PHONE_LABEL = "WhatsApp";
export const WHATSAPP_DEAL_TITLE_PREFIX = "WhatsApp: ";
export const WHATSAPP_DEAL_SOURCE_CHANNEL = "inbound";
export const WHATSAPP_USER_JID_SUFFIX = "@s.whatsapp.net";
export const WHATSAPP_GROUP_JID_SUFFIX = "@g.us";
export const WHATSAPP_LID_JID_SUFFIX = "@lid";
export const WHATSAPP_STATUS_BROADCAST_JID = "status@broadcast";
export const WHATSAPP_MEDIA_PLACEHOLDERS: Record<string, string> = {
  image: "Imagem",
  video: "Vídeo",
  gif: "GIF",
  audio: "Áudio",
  voice: "Mensagem de voz",
  document: "Documento",
  sticker: "Figurinha",
  location: "Localização",
  contact: "Contato",
  reaction: "Reação",
  unsupported: "Mensagem não suportada",
};
export const WHATSAPP_AVATAR_URL_PREFIX = "/api/whatsapp/avatar/";
export const WHATSAPP_AVATAR_HOST_SUFFIX = ".whatsapp.net";
export const WHATSAPP_AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const WHATSAPP_AVATAR_BATCH_SIZE = 15;
export const WHATSAPP_AVATAR_PAUSE_MS = 1_000;
export const WHATSAPP_AVATAR_REFRESH_SECONDS = 7 * 24 * 60 * 60;
export const WHATSAPP_AVATAR_RETRY_SECONDS = 60 * 60;
export const WHATSAPP_AVATAR_CACHE_SECONDS = 24 * 60 * 60;
export const WHATSAPP_AVATAR_DOWNLOAD_TIMEOUT_MS = 10_000;
export const WHATSAPP_AVATAR_CRON = "* * * * *";
export const WHATSAPP_AVATAR_TICK_TIMEOUT_MS = 5 * 60_000;
export const WHATSAPP_EDIT_WINDOW_MS = 15 * 60_000;
export const WHATSAPP_DELETE_WINDOW_MS = 48 * 60 * 60_000;
export const WHATSAPP_DELETED_LABEL = "Mensagem apagada";
export const WHATSAPP_STICKER_SIZE = 512;
export const WHATSAPP_STICKER_MIME = "image/webp";
export const WHATSAPP_STICKER_FILE_NAME = "figurinha";
export const WHATSAPP_STICKER_LIST_LIMIT = 60;
