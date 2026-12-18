import type { CustomFieldTarget } from "./customFieldTypes";

export interface BuiltinField {
  key: string;
  label: string;
  locked: boolean;
}

const L = (key: string, label: string): BuiltinField => ({ key, label, locked: true });
const F = (key: string, label: string): BuiltinField => ({ key, label, locked: false });

export const BUILTIN_FIELDS: Record<CustomFieldTarget, readonly BuiltinField[]> = {
  organization: [
    L("name", "Nome"),
    F("domain", "Site / domínio"),
    F("industry", "Setor"),
    F("employeeCount", "Número de funcionários"),
    F("annualRevenue", "Receita anual"),
    F("linkedinUrl", "URL do LinkedIn"),
    F("address", "Endereço"),
    F("owner", "Responsável"),
    F("label", "Etiqueta"),
  ],
  person: [
    L("name", "Nome"),
    F("firstName", "Primeiro nome"),
    F("lastName", "Sobrenome"),
    F("emails", "E-mail"),
    F("phones", "Telefone"),
    F("org", "Organização"),
    F("owner", "Responsável"),
    F("label", "Etiqueta"),
  ],
  deal: [
    L("title", "Título"),
    F("value", "Valor"),
    F("expectedCloseDate", "Data prevista de fechamento"),
    F("pipeline", "Funil"),
    F("stage", "Etapa"),
    F("org", "Organização"),
    F("person", "Pessoa"),
    F("owner", "Responsável"),
    F("label", "Etiqueta"),
  ],
  lead: [
    L("title", "Título"),
    F("value", "Valor"),
    F("expectedCloseDate", "Data prevista de fechamento"),
    F("org", "Organização"),
    F("person", "Pessoa"),
    F("owner", "Responsável"),
    F("label", "Etiqueta"),
  ],
  activity: [
    L("subject", "Assunto"),
    F("typeKey", "Tipo"),
    F("dueAt", "Data de vencimento"),
    F("durationMinutes", "Duração"),
  ],
};

function fieldFor(entity: CustomFieldTarget, key: string): BuiltinField | undefined {
  return BUILTIN_FIELDS[entity].find((f) => f.key === key);
}

export function isBuiltinFieldKey(entity: CustomFieldTarget, key: string): boolean {
  return fieldFor(entity, key) !== undefined;
}

export function isBuiltinLocked(entity: CustomFieldTarget, key: string): boolean {
  return fieldFor(entity, key)?.locked === true;
}

const IMPORT_KEY_TO_BUILTIN_KEY: Readonly<Record<string, string>> = { labels: "label" };

export function isImportFieldHidden(importFieldKey: string, hidden: ReadonlySet<string>): boolean {
  if (hidden.has(importFieldKey)) return true;
  const builtinKey = IMPORT_KEY_TO_BUILTIN_KEY[importFieldKey];
  if (builtinKey !== undefined && hidden.has(builtinKey)) return true;
  if (importFieldKey.startsWith("address.") && hidden.has("address")) return true;
  if (importFieldKey.startsWith("phones.") && hidden.has("phones")) return true;
  if (importFieldKey.startsWith("emails.") && hidden.has("emails")) return true;
  return false;
}
