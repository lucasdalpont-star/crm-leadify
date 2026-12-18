import { type ActionFailure, actionFailureMessage, settleAction } from "@/lib/actionFailure";
import type { ReportedError } from "@/types/reportedError";

export type CreatedEntityLabel = "deal" | "lead" | "organization" | "person";

export type CreateFailure = ActionFailure;

export const settleCreate = settleAction;

const ENTITY_TEXT: Record<CreatedEntityLabel, { object: string; ending: string }> = {
  deal: { object: "o negócio", ending: "o" },
  lead: { object: "o lead", ending: "o" },
  organization: { object: "a organização", ending: "a" },
  person: { object: "a pessoa", ending: "a" },
};

export function createFailureMessage(entity: CreatedEntityLabel, error: ReportedError): string {
  return actionFailureMessage(
    {
      failed: `Não foi possível criar ${ENTITY_TEXT[entity].object}.`,
      retry: `crie ${ENTITY_TEXT[entity].object}`,
      unconfirmed: `que ${ENTITY_TEXT[entity].object} foi criad${ENTITY_TEXT[entity].ending}`,
      check: "Confira se o registro já existe antes de salvar de novo.",
    },
    error,
  );
}
