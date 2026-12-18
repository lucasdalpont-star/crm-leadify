import { ERROR_IDS } from "@/constants/errorIds";
import { STRINGS } from "@/constants/strings";
import { deniedContent } from "@/features/permissions/deniedMessage";
import type { Denial } from "@/types/denial";
import { asClientError, type ReportedError } from "@/types/reportedError";
import { COMPOSER_STRINGS } from "./composer.constants";

const SESSION_INVALID = "Sua sessão não é mais válida. Recarregue a página e entre de novo.";

const MESSAGES: Record<string, string> = {
  [ERROR_IDS.UI_STALE_BUILD]:
    "O CRM Leadify foi atualizado enquanto esta página estava aberta. Recarregue a página e envie de novo.",
  [ERROR_IDS.UI_ACTION_UNCONFIRMED]: COMPOSER_STRINGS.sendUnconfirmed,
  [ERROR_IDS.AUTH_CSRF]: SESSION_INVALID,
  [ERROR_IDS.AUTH_SESSION_DEAD]: SESSION_INVALID,
  [ERROR_IDS.GMAIL_GRANT_REVOKED]:
    "O Google desconectou esta caixa de e-mail. Reconecte em Configurações e envie de novo.",
  [ERROR_IDS.GMAIL_TOKEN_DECRYPT_FAILED]:
    "As credenciais salvas desta caixa de e-mail não puderam ser lidas. Um administrador precisa reconectá-la.",
  [ERROR_IDS.GMAIL_ATTACHMENT_DENIED]:
    "Não foi possível ler um anexo. Remova-o e anexe o arquivo de novo.",
  [ERROR_IDS.GMAIL_SEND_INPUT_INVALID]:
    "Algo nesta mensagem foi rejeitado antes do envio. Confira os destinatários e o assunto.",
  [ERROR_IDS.GMAIL_API_EXHAUSTED]: STRINGS.inbox.errorSend,
  [ERROR_IDS.AINBOX_TOO_MANY_RECIPIENTS]: COMPOSER_STRINGS.tooManyAgenticRecipients,
  [ERROR_IDS.AINBOX_SEND_REJECTED]:
    "O servidor de e-mail recusou esta mensagem. Confira os destinatários e envie de novo.",
  [ERROR_IDS.GMAIL_SEND_REJECTED]:
    "O Gmail recusou esta mensagem. Confira os destinatários e os anexos e envie de novo.",
  [ERROR_IDS.GMAIL_SEND_MAY_HAVE_SENT]:
    "Este e-mail pode ter sido enviado. Confira a pasta Enviados antes de tentar de novo.",
  [ERROR_IDS.AINBOX_AUTH_FAILED]:
    "O token de acesso desta caixa de e-mail foi rejeitado. Um administrador precisa reconectá-la em Configurações.",
};

export function sendFailureMessage(error: ReportedError): string {
  const { id, denial } = asClientError(error) ?? { id: "" };
  if (id === ERROR_IDS.PERM_DENIED) return deniedContent(denial).body;
  return MESSAGES[id] ?? STRINGS.inbox.errorSend;
}

export function denialEventProps(denial: Denial | undefined): Record<string, string> {
  if (denial === undefined) return {};
  return denial.kind === "flag" ? { denialFlag: denial.flag } : { denialReason: denial.reason };
}
