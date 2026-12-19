export const WHATSAPP_BULK_CAMPAIGN_STATUS = [
  "draft",
  "sending",
  "paused",
  "completed",
  "canceled",
] as const;
export const WHATSAPP_BULK_RECIPIENT_STATUS = ["pending", "sent", "failed", "skipped"] as const;

export type WhatsAppBulkCampaignStatus = (typeof WHATSAPP_BULK_CAMPAIGN_STATUS)[number];
export type WhatsAppBulkRecipientStatus = (typeof WHATSAPP_BULK_RECIPIENT_STATUS)[number];

export const WHATSAPP_BULK_TIMEZONE = "America/Sao_Paulo";
export const WHATSAPP_BULK_DEFAULT_INTERVAL_MIN_SECONDS = 20;
export const WHATSAPP_BULK_DEFAULT_INTERVAL_MAX_SECONDS = 60;
export const WHATSAPP_BULK_DEFAULT_DAILY_LIMIT = 200;
export const WHATSAPP_BULK_DEFAULT_WINDOW_START_HOUR = 8;
export const WHATSAPP_BULK_DEFAULT_WINDOW_END_HOUR = 20;
export const WHATSAPP_BULK_MIN_INTERVAL_SECONDS = 5;
export const WHATSAPP_BULK_MAX_INTERVAL_SECONDS = 3600;
export const WHATSAPP_BULK_MAX_DAILY_LIMIT = 5000;
export const WHATSAPP_BULK_MAX_ROWS = 5000;
export const WHATSAPP_BULK_MAX_CSV_CHARS = 2_000_000;
export const WHATSAPP_BULK_PREVIEW_ROWS = 10;
export const WHATSAPP_BULK_PREVIEW_ISSUES = 50;
export const WHATSAPP_BULK_MAX_CONSECUTIVE_FAILURES = 5;
export const WHATSAPP_BULK_TICK_CRON = "* * * * *";
export const WHATSAPP_BULK_TICK_BUDGET_MS = 55_000;
export const WHATSAPP_BULK_TICK_TIMEOUT_MS = 90_000;
export const WHATSAPP_BULK_REFRESH_MS = 5000;
export const WHATSAPP_BULK_NAME_MAX = 120;
export const WHATSAPP_BULK_FAILURE_PREVIEW = 100;
export const WHATSAPP_BULK_PHONE_HEADERS = [
  "telefone",
  "phone",
  "celular",
  "whatsapp",
  "numero",
  "fone",
  "tel",
] as const;
export const WHATSAPP_BULK_NAME_HEADERS = ["nome", "name"] as const;
export const WHATSAPP_BULK_OPTOUT_WORDS = ["sair", "parar"] as const;
export const WHATSAPP_BULK_OPTOUT_NOTE = "Pediu para sair (opt-out)";
export const WHATSAPP_BULK_CANCELED_NOTE = "Campanha cancelada";
