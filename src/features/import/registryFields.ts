import type { CustomFieldType } from "@/constants/customFieldTypes";
import type { Db } from "@/db/client";
import { createDef, listDefs } from "@/features/custom-fields/defsRepo";
import type { CustomFieldDef } from "@/types/customFields";
import type { MappedRow } from "@/types/import";
import { stripAccents } from "./csvSynonyms";
import { normalizeNumberText } from "./importFieldParsers";
import { parseImportDate } from "./parseImportDate";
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
const DEAL_ADDRESS: RegistryField = {
  field: "fullAddress",
  label: "Endereço",
  name: "Endereço",
  type: "large_text",
};
const ADDRESS_ORDER = ["street", "houseNumber", "city", "region", "postal"] as const;
const TEXT_TYPES: ReadonlySet<CustomFieldType> = new Set(["text", "large_text", "autocomplete"]);
const MAX_SHORT_TEXT = 255;
const ISO_DATE_LENGTH = "YYYY-MM-DD".length;

function sameName(a: string, b: string): boolean {
  const fold = (v: string): string => stripAccents(v.trim().toLowerCase());
  return fold(a) === fold(b);
}

async function ensureDefs(
  db: Db,
  targetEntity: "organization" | "deal",
  fields: readonly RegistryField[],
  signal: AbortSignal,
): Promise<void> {
  const defs = await listDefs(
    db,
    targetEntity,
    { includeArchived: true, bypassCache: true },
    signal,
  );
  for (const { name, type } of fields) {
    if (defs.some((def) => sameName(def.name, name))) continue;
    await createDef(db, { targetEntity, name, type }, signal);
  }
}

export async function ensureRegistryDefs(
  db: Db,
  target: ImportTarget,
  signal: AbortSignal,
): Promise<void> {
  await ensureDefs(db, "organization", FIELDS, signal);
  if (target === "deal") await ensureDefs(db, "deal", [...FIELDS, DEAL_ADDRESS], signal);
}

function numberValue(text: string): number | undefined {
  const value = Number(normalizeNumberText(text));
  return Number.isFinite(value) ? value : undefined;
}

function valueFor(type: CustomFieldType, text: string): unknown {
  if (type === "monetary" || type === "numeric") return numberValue(text);
  if (type === "date") return parseImportDate(text)?.slice(0, ISO_DATE_LENGTH);
  return TEXT_TYPES.has(type) && text.length <= MAX_SHORT_TEXT ? text : undefined;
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
  for (const { field, name } of fields) {
    const text = source[field];
    if (typeof text !== "string" || text === "") continue;
    const def = defs.find((d) => d.archivedAt === null && sameName(d.name, name));
    const value = def === undefined ? undefined : valueFor(def.type, text);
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

function orgGroupOf(group: Record<string, unknown>, defs: readonly CustomFieldDef[]) {
  const { values, remarks } = resolveValues(group, FIELDS, defs);
  const rest = { ...group };
  for (const { field } of FIELDS) delete rest[field];
  return { group: withCustomFields(rest, values), remarks };
}

function fullAddressOf(group: Record<string, unknown>): string {
  const address = (group.address ?? {}) as Record<string, unknown>;
  return ADDRESS_ORDER.map((part) => address[part])
    .filter(Boolean)
    .join(", ");
}

function dealPrimaryOf(
  mapped: MappedRow,
  dealDefs: readonly CustomFieldDef[],
): Record<string, unknown> {
  const org = mapped.organization ?? {};
  const source = { ...org, [DEAL_ADDRESS.field]: fullAddressOf(org) };
  const { values } = resolveValues(source, [...FIELDS, DEAL_ADDRESS], dealDefs);
  return withCustomFields(mapped.primary, values);
}

export function applyRegistryFields(
  mapped: MappedRow,
  target: ImportTarget,
  defs: { organization: readonly CustomFieldDef[]; deal: readonly CustomFieldDef[] },
): MappedRow {
  const primary = target === "organization";
  const group = primary ? mapped.primary : mapped.organization;
  if (group === undefined) return mapped;
  const resolved = orgGroupOf(group, defs.organization);
  const out: MappedRow = primary
    ? { ...mapped, primary: resolved.group }
    : { ...mapped, organization: resolved.group };
  if (target === "deal") out.primary = dealPrimaryOf(mapped, defs.deal);
  if (resolved.remarks.length > 0) {
    out.note = { body: [mapped.note?.body, ...resolved.remarks].filter(Boolean).join("\n") };
  }
  return out;
}
