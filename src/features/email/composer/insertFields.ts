import type { ComposerContext } from "./composer.types";

export const INSERT_FIELD_LABELS = {
  DEAL_TITLE: "Título do negócio",
  DEAL_VALUE: "Valor do negócio",
  FIRST_NAME: "Primeiro nome",
  LAST_NAME: "Sobrenome",
  CONTACT_EMAIL: "E-mail do contato",
  ORG_NAME: "Nome da organização",
} as const;

export interface InsertFieldEntry {
  label: string;
  value: string;
  category?: "Pessoa" | "Negócio" | "Organização";
}

export type InsertFieldContext = ComposerContext;

export function insertFields(context: InsertFieldContext): InsertFieldEntry[] {
  if (context.kind !== "deal") return [];

  const candidates: Array<[string, string | undefined, InsertFieldEntry["category"]]> = [
    [INSERT_FIELD_LABELS.DEAL_TITLE, context.dealTitle, "Negócio"],
    [INSERT_FIELD_LABELS.DEAL_VALUE, context.dealValue, "Negócio"],
    [INSERT_FIELD_LABELS.FIRST_NAME, context.personFirstName, "Pessoa"],
    [INSERT_FIELD_LABELS.LAST_NAME, context.personLastName, "Pessoa"],
    [INSERT_FIELD_LABELS.CONTACT_EMAIL, context.personEmail, "Pessoa"],
    [INSERT_FIELD_LABELS.ORG_NAME, context.orgName, "Organização"],
  ];

  return candidates
    .filter((entry): entry is [string, string, InsertFieldEntry["category"]] => {
      const value = entry[1];
      return value !== undefined && value.length > 0;
    })
    .map(([label, value, category]) => ({ label, value, category }));
}
