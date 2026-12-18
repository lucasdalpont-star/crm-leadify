import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { asClientError, type ReportedError } from "@/types/reportedError";

export const STAGE_EDIT_ERROR_MESSAGE: Record<string, string> = {
  E_STAGE_002:
    "Ela ainda tem negócios. Recarregue a página para vê-los e escolha para onde movê-los.",
  E_STAGE_003: "Um funil precisa manter pelo menos uma etapa.",
  E_STAGE_004:
    "A etapa para onde os negócios iriam não existe mais. Recarregue a página e tente de novo.",
  [ERROR_IDS.AUTH_CSRF]: "Sua sessão expirou. Recarregue a página e tente de novo.",
  [ERROR_IDS.UI_ACTION_UNCONFIRMED]:
    "O salvamento não chegou ao servidor, então algumas alterações podem não ter sido aplicadas. Recarregue a página e tente de novo.",
};

export const STAGE_DELETE_FAILURE_REASON: Record<string, string> = {
  E_STAGE_001: "Ela já foi excluída. Recarregue a página para ver as etapas atuais.",
};

export function stageEditMessage(error: ReportedError): string {
  const { id, denial } = asClientError(error) ?? { id: "", denial: undefined };
  if (id === ERROR_IDS.PERM_DENIED) return deniedContent(denial).body;
  return STAGE_EDIT_ERROR_MESSAGE[id] ?? id;
}
