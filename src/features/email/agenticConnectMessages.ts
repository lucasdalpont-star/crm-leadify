import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { asClientError, type ReportedError } from "@/types/reportedError";

const SESSION_INVALID = "Sua sessão não é mais válida. Recarregue a página e entre de novo.";

const MESSAGES: Record<string, string> = {
  E_AINBOX_001: "O agentic inbox rejeitou o ID ou o segredo do cliente.",
  E_AINBOX_002: "Esse servidor não é o fork do agentic inbox usado pelo CRM Leadify.",
  E_AINBOX_003: "O agentic inbox não tem nenhuma caixa de e-mail com esse endereço.",
  E_AINBOX_008: "O agentic inbox enviou uma resposta que o CRM Leadify não conseguiu ler.",
  E_AINBOX_009: "Não foi possível acessar o agentic inbox. Confira a URL base.",
  E_GMAIL_027: "Esse endereço já está conectado como outra caixa de e-mail.",
  E_GMAIL_028: "Confira os campos: a URL base deve ser https e o endereço, um e-mail válido.",
  [ERROR_IDS.AINBOX_DISABLED]: "A conexão com o agentic inbox não está ativada.",
  [ERROR_IDS.AUTH_CSRF]: SESSION_INVALID,
  [ERROR_IDS.AUTH_SESSION_DEAD]: SESSION_INVALID,
  E_PERM_006: "Somente administradores podem gerenciar caixas de e-mail da equipe.",
};

export function agenticConnectMessage(error: ReportedError): string {
  const { id, denial } = asClientError(error) ?? { id: "" };
  if (id === ERROR_IDS.PERM_DENIED) return deniedContent(denial).body;
  return MESSAGES[id] ?? `Falha ao conectar (${id}).`;
}

const MAILBOX_MESSAGES: Record<string, string> = {
  E_AINBOX_001:
    "O token de acesso desta caixa de e-mail foi rejeitado pelo agentic inbox. Reconecte com novas credenciais.",
};

export function agenticMailboxErrorMessage(errorId: string): string {
  return (
    MAILBOX_MESSAGES[errorId] ??
    MESSAGES[errorId] ??
    `Esta caixa de e-mail relatou um erro (${errorId}).`
  );
}
