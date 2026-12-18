import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { asClientError, type ReportedError } from "@/types/reportedError";

export interface DealActionErrorContent {
  title: string;
  body: string;
}

const GENERIC: DealActionErrorContent = {
  title: "Não foi possível salvar sua alteração",
  body: "Algo deu errado. Atualize a página e tente de novo.",
};

const CONTENT: Record<string, DealActionErrorContent> = {
  [ERROR_IDS.DEAL_PRECONDITION]: {
    title: "Este negócio foi alterado em outro lugar",
    body: "Este negócio mudou enquanto você editava. Recarregamos os dados, tente sua alteração de novo.",
  },
  [ERROR_IDS.DEAL_CONVERT_ARCHIVED]: {
    title: "Este negócio está arquivado",
    body: "Negócios arquivados não podem ser convertidos em lead. Se já foi convertido, o lead está em Leads. Caso contrário, desarquive o negócio na visão Arquivados do funil e tente de novo.",
  },
  [ERROR_IDS.DEAL_NOT_FOUND]: {
    title: "Negócio indisponível",
    body: "Este negócio não está mais disponível para você. Ele pode ter sido excluído ou a visibilidade mudou.",
  },
  [ERROR_IDS.DEAL_LOST_REASON_MISSING]: {
    title: "Informe o motivo da perda",
    body: "Seu espaço de trabalho exige um motivo de perda. Escolha um motivo na lista para marcar este negócio como perdido.",
  },
  [ERROR_IDS.DEAL_LOST_REASON_INVALID]: {
    title: "Motivo de perda indisponível",
    body: "Esse motivo de perda não está mais disponível. Atualize a página e escolha outro.",
  },
  [ERROR_IDS.AUTH_SESSION_DEAD]: {
    title: "Sua sessão expirou",
    body: "Entre de novo para continuar.",
  },
  [ERROR_IDS.AUTH_CSRF]: {
    title: "Sua sessão expirou",
    body: "Atualize a página e tente de novo.",
  },
};

export function dealActionErrorContent(error?: ReportedError): DealActionErrorContent {
  const client = asClientError(error);
  if (client === undefined) return GENERIC;
  if (client.id === ERROR_IDS.PERM_DENIED) return deniedContent(client.denial);
  return CONTENT[client.id] ?? GENERIC;
}
