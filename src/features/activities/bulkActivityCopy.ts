import { ERROR_IDS } from "@/constants/errorIds";
import type { ActionFailureCopy } from "@/lib/actionFailure";
import type { BulkActivityFailure } from "./bulkCreate";

export type BulkActivityTarget = "deal" | "lead";

export const BULK_ASSIGNEE_PER_RECORD: Record<BulkActivityTarget, string> = {
  deal: "Responsável de cada negócio",
  lead: "Responsável de cada lead",
};

export const BULK_ACTIVITY_CREATE_COPY: ActionFailureCopy = {
  failed: "Não foi possível criar as atividades",
  retry: "adicione as atividades",
  unconfirmed: "que as atividades foram criadas",
  check: "Confira em Atividades antes de salvar de novo.",
};

const FAILURE_REASONS: Readonly<Record<string, string>> = {
  [ERROR_IDS.DEAL_ARCHIVED_NO_ACTIVITY]: "negócio arquivado",
  [ERROR_IDS.DEAL_NOT_FOUND]: "negócio não encontrado ou sem acesso",
  [ERROR_IDS.LEAD_NOT_FOUND]: "lead não encontrado ou sem acesso",
  [ERROR_IDS.USER_NOT_FOUND]: "responsável inativo",
  [ERROR_IDS.ACTIVITY_END_BEFORE_START]: "o fim é antes do início",
};

export function createdSummary(created: number): string {
  return created === 1 ? "1 atividade criada." : `${created} atividades criadas.`;
}

export function failedSummary(failed: number): string {
  return failed === 1 ? "1 falhou." : `${failed} falharam.`;
}

export function failureLines(failures: readonly BulkActivityFailure[]): string[] {
  const counts = new Map<string, number>();
  for (const { errorId } of failures) {
    const reason = FAILURE_REASONS[errorId] ?? `erro ${errorId}`;
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts].map(([reason, count]) => `${count}: ${reason}`);
}
