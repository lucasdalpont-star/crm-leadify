import { type AppError, ERROR_IDS } from "@/constants/errorIds";

export const SEND_ERROR_NETWORK = "Não foi possível falar com o WhatsApp. Tente novamente.";
export const SEND_ERROR_AUTH =
  "O servidor de WhatsApp recusou a chave de acesso. Avise o administrador.";
export const SEND_ERROR_REFUSED = "O WhatsApp recusou o envio. Confira o número e tente novamente.";
export const SEND_ERROR_UNKNOWN = "Não foi possível enviar a mensagem.";
export const SEND_ERROR_NOT_CONNECTED =
  "O número de WhatsApp está desconectado. Reconecte para enviar.";

const MESSAGE_BY_ERROR: Record<string, string> = {
  [ERROR_IDS.WA_EVOLUTION_NETWORK_FAILED]: SEND_ERROR_NETWORK,
  [ERROR_IDS.WA_EVOLUTION_UNAUTHORIZED]: SEND_ERROR_AUTH,
  [ERROR_IDS.WA_EVOLUTION_HTTP_FAILED]: SEND_ERROR_REFUSED,
  [ERROR_IDS.WA_NOT_CONNECTED]: SEND_ERROR_NOT_CONNECTED,
};

export function readableSendError(error: AppError): string {
  return MESSAGE_BY_ERROR[error.id] ?? SEND_ERROR_UNKNOWN;
}
