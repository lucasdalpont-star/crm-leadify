export const EMAIL_BULK_CAMPAIGN_STATUS = [
  "draft",
  "sending",
  "paused",
  "completed",
  "canceled",
] as const;
export const EMAIL_BULK_RECIPIENT_STATUS = [
  "pending",
  "sending",
  "sent",
  "failed",
  "skipped",
] as const;
export const EMAIL_BULK_SUPPRESSION_REASON = ["unsubscribe", "bounce"] as const;

export type EmailBulkCampaignStatus = (typeof EMAIL_BULK_CAMPAIGN_STATUS)[number];
export type EmailBulkRecipientStatus = (typeof EMAIL_BULK_RECIPIENT_STATUS)[number];
export type EmailBulkSuppressionReason = (typeof EMAIL_BULK_SUPPRESSION_REASON)[number];

export const EMAIL_BULK_TIMEZONE = "America/Sao_Paulo";
export const EMAIL_BULK_DEFAULT_INTERVAL_MIN_SECONDS = 180;
export const EMAIL_BULK_DEFAULT_INTERVAL_MAX_SECONDS = 480;
export const EMAIL_BULK_MIN_INTERVAL_SECONDS = 60;
export const EMAIL_BULK_MAX_INTERVAL_SECONDS = 3600;
export const EMAIL_BULK_DEFAULT_DAILY_LIMIT = 30;
export const EMAIL_BULK_MAX_DAILY_LIMIT = 100;
export const EMAIL_BULK_DEFAULT_WINDOW_START_HOUR = 9;
export const EMAIL_BULK_DEFAULT_WINDOW_END_HOUR = 18;
export const EMAIL_BULK_EARLIEST_HOUR = 8;
export const EMAIL_BULK_LATEST_HOUR = 20;
export const EMAIL_BULK_MAX_RECIPIENTS = 1000;
export const EMAIL_BULK_MAX_CONSECUTIVE_FAILURES = 5;
export const EMAIL_BULK_MAX_SKIPS_PER_TICK = 50;
export const EMAIL_BULK_STALE_CLAIM_MS = 600_000;
export const EMAIL_BULK_SEND_TIMEOUT_MS = 60_000;
export const EMAIL_BULK_TICK_CRON = "* * * * *";
export const EMAIL_BULK_TICK_TIMEOUT_MS = 300_000;
export const EMAIL_BULK_READ_TIMEOUT_MS = 15_000;
export const EMAIL_BULK_REFRESH_MS = 10_000;
export const EMAIL_BULK_NAME_MAX = 120;
export const EMAIL_BULK_LIST_LIMIT = 200;
export const EMAIL_BULK_BOUNCE_LOOKBACK_DAYS = 14;
export const EMAIL_BULK_SENDER_PROVIDERS = ["imap", "gmail"] as const;
export const EMAIL_BULK_UNSUBSCRIBE_PATH = "/descadastro";

export const EMAIL_BULK_NOTES = {
  waiting: "Aguardando dia útil, horário comercial ou limite diário.",
  auth: "Pausado: o provedor recusou o login da caixa. Reconecte a caixa antes de retomar.",
  limit: "Pausado: o provedor avisou limite ou bloqueio de envio. Espere antes de retomar.",
  failures: "Pausado após 5 falhas seguidas. Confira a caixa antes de retomar.",
  mailbox: "Pausado: caixa desconectada ou quem criou o lote perdeu o acesso a ela.",
  canceled: "Lote cancelado",
  unsubscribed: "Descadastrado",
  bounced: "Endereço com devolução (bounce)",
  contacted: "Já contatado por outro lote com o mesmo modelo",
  invalidEmail: "E-mail inválido",
  hidden: "Contato removido ou sem acesso",
  missing: "Variável sem valor",
  uncertain: "Resultado incerto. Confira a pasta Enviadas. Não será reenviado.",
  rejected: "Recusado pelo servidor de e-mail",
  noRecord: "Enviado, mas a cópia não entrou na conversa. Ela deve aparecer na sincronização.",
} as const;

export const EMAIL_BULK_ACTIVITY_TYPE_KEY = "email";
const ACTIVITY_SUBJECT_MAX = 255;

export function emailBulkActivitySubject(subject: string): string {
  const frame = 'E-mail "" enviado'.length;
  return `E-mail "${subject.slice(0, ACTIVITY_SUBJECT_MAX - frame)}" enviado`;
}
