import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { asClientError, type ReportedError } from "@/types/reportedError";
import { SAVE_ERROR_MESSAGE } from "./constants";

const MESSAGES: Record<string, string> = {
  E_CONTACT_001: "Este registro não está mais disponível.",
  E_CONTACT_008: "Esse valor não é válido.",
  [ERROR_IDS.AUTH_SESSION_DEAD]: "Sua sessão expirou. Entre de novo.",
  [ERROR_IDS.AUTH_CSRF]: "Sua sessão expirou. Atualize a página e tente de novo.",
};

export function saveErrorMessage(error?: ReportedError): string {
  const client = asClientError(error);
  if (client === undefined) return SAVE_ERROR_MESSAGE;
  if (client.id === ERROR_IDS.PERM_DENIED) return deniedContent(client.denial).body;
  return MESSAGES[client.id] ?? SAVE_ERROR_MESSAGE;
}
