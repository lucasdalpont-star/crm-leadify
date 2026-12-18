import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { asClientError, type ReportedError } from "@/types/reportedError";

const SESSION_INVALID = "Sua sessão não é mais válida. Recarregue a página e entre de novo.";

const MESSAGES: Record<string, string> = {
  E_IMAP_001: "O servidor de e-mail rejeitou o usuário ou a senha.",
  E_IMAP_002:
    "Não foi possível acessar o servidor de e-mail. Confira o host, a porta e as configurações de TLS.",
  E_IMAP_003: "Essa caixa de e-mail não tem a pasta INBOX.",
  E_IMAP_009: "As credenciais IMAP salvas não puderam ser lidas. Reconecte a caixa de e-mail.",
  E_IMAP_013:
    "O certificado do servidor não é confiável. Se este servidor usa um certificado privado, ative a opção de certificado autoassinado.",
  E_IMAP_017:
    "O servidor de e-mail não oferece STARTTLS. Use TLS implícito ou ative o STARTTLS no servidor.",
  E_GMAIL_027: "Esse endereço já está conectado como outra caixa de e-mail.",
  E_EMAIL_004: "Você já tem uma caixa de e-mail pessoal.",
  E_GMAIL_028: "Confira os campos: o host deve ser um nome ou IP e o endereço, um e-mail válido.",
  [ERROR_IDS.IMAP_DISABLED]: "As caixas de e-mail IMAP não estão ativadas.",
  [ERROR_IDS.AUTH_CSRF]: SESSION_INVALID,
  [ERROR_IDS.AUTH_SESSION_DEAD]: SESSION_INVALID,
  E_PERM_006: "Somente administradores podem gerenciar caixas de e-mail da equipe.",
};

export function imapConnectMessage(error: ReportedError): string {
  const { id, denial } = asClientError(error) ?? { id: "" };
  if (id === ERROR_IDS.PERM_DENIED) return deniedContent(denial).body;
  return MESSAGES[id] ?? `Falha ao conectar (${id}).`;
}
