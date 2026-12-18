import { ERROR_IDS } from "@/constants/errorIds";
import type { ActionFailureCopy } from "@/lib/actionFailure";

const ARCHIVED_DEAL_ACTIVITY =
  "Este negócio está arquivado. Desarquive-o na visão Arquivados do funil para adicionar ou mover atividades para ele.";

export const ACTIVITY_CREATE_COPY: ActionFailureCopy = {
  failed: "Não foi possível criar a atividade",
  retry: "adicione a atividade",
  unconfirmed: "que a atividade foi criada",
  check: "Procure por ela antes de salvar de novo.",
  byErrorId: { [ERROR_IDS.DEAL_ARCHIVED_NO_ACTIVITY]: ARCHIVED_DEAL_ACTIVITY },
};

export const ACTIVITY_SAVE_COPY: ActionFailureCopy = {
  failed: "Não foi possível salvar a atividade",
  retry: "salve a atividade",
  unconfirmed: "que a atividade foi salva",
  check: "Confira antes de salvar de novo.",
  byErrorId: { [ERROR_IDS.DEAL_ARCHIVED_NO_ACTIVITY]: ARCHIVED_DEAL_ACTIVITY },
};
