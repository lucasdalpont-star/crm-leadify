import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { asClientError, type ReportedError } from "@/types/reportedError";

export interface ActionErrorContent {
  title: string;
  body: string;
}

const GENERIC: ActionErrorContent = {
  title: "Não foi possível concluir a ação",
  body: "Algo deu errado e sua alteração não foi salva. Atualize a página e tente de novo.",
};

const CONTENT: Record<string, ActionErrorContent> = {
  [ERROR_IDS.AUTH_SESSION_DEAD]: {
    title: "Sua sessão expirou",
    body: "Entre de novo para continuar.",
  },
  [ERROR_IDS.AUTH_CSRF]: {
    title: "Sua sessão expirou",
    body: "Atualize a página e tente de novo.",
  },
  [ERROR_IDS.PERM_TEAM_MAILBOX_MEMBER_REQUIRED]: {
    title: "Você não tem permissão",
    body: "Somente membros desta caixa de e-mail da equipe podem fazer isso. Fale com o administrador da sua organização, que pode adicionar você.",
  },
  [ERROR_IDS.PERM_TEAM_MAILBOX_ADMIN_REQUIRED]: {
    title: "Você não tem permissão",
    body: "Somente administradores podem gerenciar caixas de e-mail da equipe. Fale com o administrador da sua organização.",
  },
  [ERROR_IDS.LEAD_CONVERT_NO_PIPELINE]: {
    title: "Nenhum funil para converter",
    body: "Crie um funil em Configurações e converta este lead de novo.",
  },
  [ERROR_IDS.LEAD_ALREADY_CONVERTED]: {
    title: "Este lead já foi convertido",
    body: "Ele já tem um negócio. Atualize a página para ver o estado atual.",
  },
  [ERROR_IDS.UI_STALE_BUILD]: {
    title: "O CRM Leadify foi atualizado",
    body: "Esta página está desatualizada. Recarregue a página e tente de novo. (E_UI_002)",
  },
  [ERROR_IDS.UI_ACTION_UNCONFIRMED]: {
    title: "Não foi possível confirmar a alteração",
    body: "A solicitação não teve resposta, então a alteração pode não ter sido salva. Confira o registro antes de tentar de novo. (E_UI_003)",
  },
  [ERROR_IDS.DEAL_FILTER_INVALID]: {
    title: "Uma das condições não é válida",
    body: "Confira o valor de cada condição: um campo numérico precisa de um número e um campo de data precisa de uma data.",
  },
  [ERROR_IDS.DEAL_BULK_ARCHIVE_PARTIAL]: {
    title: "Alguns negócios não foram arquivados",
    body: "Os negócios que você não pode editar continuam na lista. Os demais foram para a aba Arquivados.",
  },
  [ERROR_IDS.DEAL_BULK_STAGE_PARTIAL]: {
    title: "Alguns negócios não foram movidos",
    body: "Negócios ganhos, perdidos e os que você não pode editar mantiveram a etapa. Os demais foram movidos.",
  },
};

export function actionErrorContent(error?: ReportedError): ActionErrorContent {
  const client = asClientError(error);
  if (client === undefined) return GENERIC;
  if (client.id === ERROR_IDS.PERM_DENIED) return deniedContent(client.denial);
  return CONTENT[client.id] ?? GENERIC;
}
