import { EMAIL_LABELS, PHONE_LABELS } from "@/constants/contactPointLabels";
import type { ImportSource } from "@/constants/importSources";
import {
  PIPEDRIVE_ACTIVITY_FIELDS,
  PIPEDRIVE_DEAL_FIELDS,
  PIPEDRIVE_LEAD_FIELDS,
  PIPEDRIVE_NOTE_FIELDS,
  PIPEDRIVE_ORGANIZATION_FIELDS,
  PIPEDRIVE_PERSON_FIELDS,
} from "./pipedriveImportFields";
import { REGISTRY_FIELDS } from "./registryFields";
import type { ImportTarget } from "./wizardState";

export const MAX_IMPORT_CSV_BYTES = 26_214_400;

export type MappableEntity = ImportTarget | "note";

export interface StandardImportField {
  field: string;
  label: string;
  required: boolean;
  satisfiedBy?: readonly string[];
  sources?: readonly ImportSource[];
}

export const PERSON_NAME_PARTS = ["firstName", "lastName"] as const;

export const ADDRESS_PREFIX = "address.";
export const EMAIL_FIELD_PREFIX = "emails.";
export const PHONE_FIELD_PREFIX = "phones.";

const CSV_ONLY = ["csv"] as const;

const contactPointFields = (
  prefix: string,
  kind: "E-mail" | "Telefone",
  labels: readonly string[],
): StandardImportField[] =>
  labels.map((label) => ({
    field: `${prefix}${label.toLowerCase()}`,
    label: `${kind}: ${label}`,
    required: false,
  }));

export const ENTITY_FIELDS: Record<MappableEntity, readonly StandardImportField[]> = {
  person: [
    { field: "name", label: "Nome", required: true, satisfiedBy: PERSON_NAME_PARTS },
    { field: "firstName", label: "Primeiro nome", required: false },
    { field: "lastName", label: "Sobrenome", required: false },
    ...contactPointFields(EMAIL_FIELD_PREFIX, "E-mail", EMAIL_LABELS),
    ...contactPointFields(PHONE_FIELD_PREFIX, "Telefone", PHONE_LABELS),
    ...PIPEDRIVE_PERSON_FIELDS,
  ],
  organization: [
    { field: "name", label: "Nome", required: true },
    ...Object.values(REGISTRY_FIELDS).map(({ field, label }) => ({
      field,
      label,
      required: false,
      sources: CSV_ONLY,
    })),
    { field: "domain", label: "Site / domínio", required: false },
    { field: "industry", label: "Setor", required: false },
    { field: "employeeCount", label: "Número de funcionários", required: false },
    { field: "annualRevenue", label: "Receita anual", required: false },
    { field: "linkedinUrl", label: "URL do LinkedIn", required: false },
    { field: "address.houseNumber", label: "Endereço: número", required: false },
    { field: "address.street", label: "Endereço: rua", required: false },
    { field: "address.city", label: "Endereço: cidade", required: false },
    { field: "address.region", label: "Endereço: estado / região", required: false },
    { field: "address.postal", label: "Endereço: CEP", required: false },
    { field: "address.country", label: "Endereço: país", required: false },
    { field: "address.lat", label: "Endereço: latitude", required: false },
    { field: "address.lng", label: "Endereço: longitude", required: false },
    ...PIPEDRIVE_ORGANIZATION_FIELDS,
  ],
  deal: [
    { field: "title", label: "Título", required: true },
    { field: "value", label: "Valor", required: false },
    { field: "expectedCloseDate", label: "Data prevista de fechamento", required: false },
    { field: "pipeline", label: "Funil", required: false },
    { field: "stage", label: "Etapa", required: false },
    { field: "sourceChannel", label: "Canal de origem", required: false, sources: CSV_ONLY },
    ...PIPEDRIVE_DEAL_FIELDS,
  ],
  lead: [
    { field: "title", label: "Título", required: true },
    { field: "value", label: "Valor", required: false },
    { field: "expectedCloseDate", label: "Data prevista de fechamento", required: false },
    { field: "sourceChannel", label: "Canal de origem", required: false, sources: CSV_ONLY },
    {
      field: "sourceChannelId",
      label: "ID do canal de origem",
      required: false,
      sources: CSV_ONLY,
    },
    ...PIPEDRIVE_LEAD_FIELDS,
  ],
  activity: [
    { field: "subject", label: "Assunto", required: true },
    { field: "typeKey", label: "Tipo", required: false },
    { field: "dueAt", label: "Data de vencimento", required: false },
    { field: "durationMinutes", label: "Duração (minutos)", required: false },
    ...PIPEDRIVE_ACTIVITY_FIELDS,
  ],
  note: [{ field: "body", label: "Nota", required: false }, ...PIPEDRIVE_NOTE_FIELDS],
};

export const ENTITY_LABELS: Record<MappableEntity, string> = {
  person: "Pessoa",
  organization: "Organização",
  deal: "Negócio",
  lead: "Lead",
  activity: "Atividade",
  note: "Nota",
};

export function qualifiedFieldLabel(entity: MappableEntity, fieldLabel: string): string {
  const entityLabel = ENTITY_LABELS[entity];
  if (fieldLabel === entityLabel) return entityLabel;
  return `${entityLabel}[${fieldLabel}]`;
}

export function primaryEntityOf(target: ImportTarget): MappableEntity {
  return target;
}

export const TARGET_ENTITY_GROUPS: Record<ImportTarget, readonly MappableEntity[]> = {
  person: ["person", "organization", "note"],
  organization: ["organization", "note"],
  deal: ["deal", "organization", "person", "note"],
  lead: ["lead", "organization", "person", "note"],
  activity: ["activity"],
  note: ["note"],
};

export const STANDARD_IMPORT_FIELDS: Record<ImportTarget, readonly StandardImportField[]> = {
  person: ENTITY_FIELDS.person,
  organization: ENTITY_FIELDS.organization,
  deal: ENTITY_FIELDS.deal,
  lead: ENTITY_FIELDS.lead,
  activity: ENTITY_FIELDS.activity,
  note: ENTITY_FIELDS.note.map((f) => (f.field === "body" ? { ...f, required: true } : f)),
};

export const IMPORT_TARGETS = [
  "person",
  "organization",
  "deal",
  "lead",
  "activity",
  "note",
] as const satisfies readonly ImportTarget[];

export const PIPEDRIVE_ID_FIELD = "pipedriveId";

const PIPEDRIVE_ID_REQUIRED_TARGETS: readonly ImportTarget[] = [
  "person",
  "organization",
  "deal",
  "lead",
  "activity",
  "note",
];

const SOURCE_TARGETS: Record<ImportSource, readonly ImportTarget[]> = {
  csv: ["person", "organization", "deal", "lead", "activity"],
  pipedrive: ["person", "organization", "deal", "lead", "activity", "note"],
};

export function isFieldOfferedFor(field: StandardImportField, source: ImportSource): boolean {
  return field.sources === undefined || field.sources.includes(source);
}

export const SIDE_NOTE_FIELD = "body";

export function isFieldOfferedInGroup(
  entity: MappableEntity,
  target: ImportTarget,
  field: StandardImportField,
): boolean {
  return entity !== "note" || target === "note" || field.field === SIDE_NOTE_FIELD;
}

export function fieldsFor(entity: MappableEntity, source: ImportSource): StandardImportField[] {
  return ENTITY_FIELDS[entity].filter((f) => isFieldOfferedFor(f, source));
}

export function targetsFor(source: ImportSource): readonly ImportTarget[] {
  return SOURCE_TARGETS[source];
}

export function requiredFieldsFor(
  target: ImportTarget,
  source: ImportSource,
): StandardImportField[] {
  const required = STANDARD_IMPORT_FIELDS[target].filter((f) => f.required);
  if (source !== "pipedrive" || !PIPEDRIVE_ID_REQUIRED_TARGETS.includes(target)) return required;
  const idField = ENTITY_FIELDS[target].find((f) => f.field === PIPEDRIVE_ID_FIELD);
  return idField === undefined ? required : [...required, idField];
}
