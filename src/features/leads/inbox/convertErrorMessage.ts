import { ERROR_IDS } from "@/constants/errorIds";
import { deniedContent } from "@/features/permissions/deniedMessage";
import { actionFailureMessage } from "@/lib/actionFailure";
import { asClientError, type ReportedError } from "@/types/reportedError";

const MESSAGES: Record<string, string> = {
  [ERROR_IDS.LEAD_ALREADY_CONVERTED]: "Este lead já foi convertido.",
  [ERROR_IDS.LEAD_NOT_FOUND]: "Este lead mudou desde que foi carregado. Atualizando.",
  [ERROR_IDS.LEAD_CONVERT_NO_PIPELINE]:
    "Nenhum funil de destino está configurado para a conversão.",
  [ERROR_IDS.DB_WRITE_FAILED]: `Não foi possível converter este lead. Nada foi alterado, tente de novo. (${ERROR_IDS.DB_WRITE_FAILED})`,
};

const LEAD_CONVERT_COPY = {
  failed: "Não foi possível converter este lead.",
  retry: "converta o lead",
  unconfirmed: "que o lead foi convertido",
  check: "Confira o lead antes de converter de novo.",
};

export function convertErrorMessage(reported: ReportedError): string {
  const { id, denial } = asClientError(reported) ?? { id: "", denial: undefined };
  if (id === ERROR_IDS.PERM_DENIED) return deniedContent(denial).body;
  if (id === ERROR_IDS.UI_STALE_BUILD || id === ERROR_IDS.UI_ACTION_UNCONFIRMED) {
    return actionFailureMessage(LEAD_CONVERT_COPY, reported);
  }
  return MESSAGES[id] ?? LEAD_CONVERT_COPY.failed;
}
