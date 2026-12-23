import type { CustomFieldTarget, CustomFieldType } from "@/constants/customFieldTypes";
import type { Db } from "@/db/client";
import { createDef, listDefs } from "@/features/custom-fields/defsRepo";
import type { CustomFieldDef } from "@/types/customFields";
import type { MappedRow } from "@/types/import";
import { stripAccents } from "./csvSynonyms";
import { normalizeNumberText } from "./importFieldParsers";
import { parseImportDate } from "./parseImportDate";
import { upgradeRegistryDef } from "./registryDefUpgrade";
import type { ImportTarget } from "./wizardState";

interface RegistryField {
  field: string;
  label: string;
  name: string;
  type: CustomFieldType;
}

export const REGISTRY_FIELDS = {
  cnpj: { field: "cnpj", label: "CNPJ", name: "CNPJ", type: "text" },
  legalName: {
    field: "legalName",
    label: "Razão social (cadastro)",
    name: "Razão social",
    type: "text",
  },
  shareCapital: {
    field: "shareCapital",
    label: "Capital social",
    name: "Capital social",
    type: "monetary",
  },
  openedAt: {
    field: "openedAt",
    label: "Data de abertura",
    name: "Data de abertura",
    type: "date",
  },
  consultedAt: {
    field: "consultedAt",
    label: "Data da consulta",
    name: "Data da consulta",
    type: "date",
  },
  partners: { field: "partners", label: "Sócios", name: "Sócios", type: "large_text" },
} as const satisfies Record<string, RegistryField>;

const FIELDS: readonly RegistryField[] = Object.values(REGISTRY_FIELDS);
const PARTNERS = REGISTRY_FIELDS.partners;
const RECORD_FIELDS: readonly RegistryField[] = FIELDS.filter((f) => f !== PARTNERS);
const TEXT_TYPES: ReadonlySet<CustomFieldType> = new Set(["text", "large_text", "autocomplete"]);
const MAX_SHORT_TEXT = 255;
const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

function sameName(a: string, b: string): boolean {
  const fold = (v: string): string => stripAccents(v.trim().toLowerCase());
  return fold(a) === fold(b);
}

async function ensureDefs(
  db: Db,
  targetEntity: CustomFieldTarget,
  fields: readonly RegistryField[],
  signal: AbortSignal,
): Promise<void> {
  const defs = await listDefs(
    db,
    targetEntity,
    { includeArchived: true, bypassCache: true },
    signal,
  );
  for (const wanted of fields) {
    const matches = defs.filter((def) => sameName(def.name, wanted.name));
    const active = matches.find((def) => def.archivedAt === null);
    if (active !== undefined) await upgradeRegistryDef(db, active, wanted);
    else if (matches.length === 0) {
      await createDef(db, { targetEntity, name: wanted.name, type: wanted.type }, signal);
    }
  }
}

export async function ensureRegistryDefs(
  db: Db,
  target: ImportTarget,
  signal: AbortSignal,
): Promise<void> {
  if (target !== "deal" && target !== "lead") {
    await ensureDefs(db, "organization", FIELDS, signal);
    return;
  }
  await ensureDefs(db, target, RECORD_FIELDS, signal);
  await ensureDefs(db, "person", [PARTNERS], signal);
}

function numberValue(text: string): number | undefined {
  const value = Number(normalizeNumberText(text));
  return Number.isFinite(value) ? value : undefined;
}

function valueFor(type: CustomFieldType, wanted: CustomFieldType, text: string): unknown {
  if (type === "monetary" || type === "numeric") return numberValue(text);
  if (type === "date") return parseImportDate(text)?.slice(0, ISO_DATE_LENGTH);
  if (!TEXT_TYPES.has(type)) return undefined;
  if (type !== "large_text" && text.length > MAX_SHORT_TEXT) return undefined;
  return wanted === "date" ? brazilianDate(text) : text;
}

function brazilianDate(text: string): string {
  const iso = parseImportDate(text)?.slice(0, ISO_DATE_LENGTH);
  return iso === undefined ? text : iso.split("-").reverse().join("/");
}

interface Resolved {
  values: Record<string, unknown>;
  remarks: string[];
}

function resolveValues(
  source: Record<string, unknown>,
  fields: readonly RegistryField[],
  defs: readonly CustomFieldDef[],
): Resolved {
  const values: Record<string, unknown> = {};
  const remarks: string[] = [];
  for (const { field, name, type } of fields) {
    const text = source[field];
    if (typeof text !== "string" || text === "") continue;
    const def = defs.find((d) => d.archivedAt === null && sameName(d.name, name));
    const value = def === undefined ? undefined : valueFor(def.type, type, text);
    if (def === undefined || value === undefined) remarks.push(`${name}: ${text}`);
    else values[def.key] = value;
  }
  return { values, remarks };
}

function withCustomFields(
  group: Record<string, unknown>,
  values: Record<string, unknown>,
): Record<string, unknown> {
  if (Object.keys(values).length === 0) return group;
  return { ...group, customFields: { ...(group.customFields as object), ...values } };
}

function withoutRegistryFields(group: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...group };
  for (const { field } of FIELDS) delete rest[field];
  return rest;
}

function withRemarks(mapped: MappedRow, remarks: readonly string[]): MappedRow {
  if (remarks.length === 0) return mapped;
  return { ...mapped, note: { body: [mapped.note?.body, ...remarks].filter(Boolean).join("\n") } };
}

interface RegistryDefs {
  organization: readonly CustomFieldDef[];
  record: readonly CustomFieldDef[];
  person: readonly CustomFieldDef[];
}

function applyToPipelineRecord(mapped: MappedRow, defs: RegistryDefs): MappedRow {
  const org = mapped.organization;
  if (org === undefined) return mapped;
  const record = resolveValues(org, RECORD_FIELDS, defs.record);
  const partners = resolveValues(org, [PARTNERS], mapped.person === undefined ? [] : defs.person);
  const out: MappedRow = {
    ...mapped,
    primary: withCustomFields(mapped.primary, record.values),
    organization: withoutRegistryFields(org),
  };
  if (mapped.person !== undefined) out.person = withCustomFields(mapped.person, partners.values);
  return withRemarks(out, [...record.remarks, ...partners.remarks]);
}

export function applyRegistryFields(
  mapped: MappedRow,
  target: ImportTarget,
  defs: RegistryDefs,
): MappedRow {
  if (target === "deal" || target === "lead") return applyToPipelineRecord(mapped, defs);
  const primary = target === "organization";
  const group = primary ? mapped.primary : mapped.organization;
  if (group === undefined) return mapped;
  const { values, remarks } = resolveValues(group, FIELDS, defs.organization);
  const resolved = withCustomFields(withoutRegistryFields(group), values);
  const out: MappedRow = primary
    ? { ...mapped, primary: resolved }
    : { ...mapped, organization: resolved };
  return withRemarks(out, remarks);
}
