import { MAX_INDUSTRY_LEN } from "@/features/contacts/fieldBounds";
import type { ParsedCsv } from "./csvParse";
import { stripAccents } from "./csvSynonyms";
import { REGISTRY_FIELDS } from "./registryFields";
import {
  formatCep,
  formatCnpj,
  formatHouseNumber,
  type Partner,
  type Phones,
  partnerText,
  readEmails,
  readPartners,
  readPhones,
  titleCase,
} from "./registryText";
import type { ImportTarget } from "./wizardState";

export type RegistryTarget = Extract<ImportTarget, "deal" | "lead" | "organization">;

const SIGNATURE = ["cnpj", "razao social", "socios"] as const;
const SOURCE_NAME = "Outbound";
const CORPORATE_PARTNER = "jurídica";

type Cells = (name: string) => string;

interface Company {
  name: string;
  columns: Record<string, string>;
  fullActivity: string;
}

interface Contacts {
  partners: Partner[];
  phones: Phones;
  emails: { valid: string[]; invalid: string[] };
  funnel: string;
}

const headerKey = (header: string): string => stripAccents(header.trim().toLowerCase());

export function isRegistryExport(headers: readonly string[]): boolean {
  const keys = new Set(headers.map(headerKey));
  return SIGNATURE.every((key) => keys.has(key));
}

export function isRegistryTarget(target: string): target is RegistryTarget {
  return target === "deal" || target === "lead" || target === "organization";
}

function cellsOf(row: Record<string, string>): Cells {
  const byKey = new Map(Object.entries(row).map(([h, v]) => [headerKey(h), v.trim()]));
  return (name) => byKey.get(name) ?? "";
}

function streetOf(cell: Cells): string {
  return [cell("rua/avenida") || cell("logradouro"), cell("complemento"), cell("bairro")]
    .filter((part) => part !== "")
    .map(titleCase)
    .join(", ");
}

function companyOf(cell: Cells): Company {
  const legalName = titleCase(cell("razao social"));
  const activity = cell("descricao da atividade principal");
  return {
    name: titleCase(cell("nome fantasia")) || legalName,
    fullActivity: activity.length > MAX_INDUSTRY_LEN ? activity : "",
    columns: {
      "Endereço: rua": streetOf(cell),
      "Endereço: número": formatHouseNumber(cell("numero")),
      CEP: formatCep(cell("cep")),
      Cidade: titleCase(cell("municipio")),
      Estado: cell("uf"),
      Setor: activity.slice(0, MAX_INDUSTRY_LEN).trim(),
      [REGISTRY_FIELDS.cnpj.label]: formatCnpj(cell("cnpj")),
      [REGISTRY_FIELDS.legalName.label]: legalName,
      [REGISTRY_FIELDS.shareCapital.label]: cell("capital social"),
      [REGISTRY_FIELDS.openedAt.label]: cell("data de abertura"),
      [REGISTRY_FIELDS.consultedAt.label]: cell("data da consulta"),
      [REGISTRY_FIELDS.partners.label]: readPartners(cell("socios")).map(partnerText).join(", "),
    },
  };
}

function contactsOf(cell: Cells): Contacts {
  return {
    partners: readPartners(cell("socios")),
    phones: readPhones(cell("telefones")),
    emails: readEmails(cell("e-mail")),
    funnel: cell("funil"),
  };
}

function line(label: string, values: readonly string[]): string {
  return values.length === 0 ? "" : `${label}: ${values.join(", ")}`;
}

function remarks(lines: readonly string[], company: Company, contacts: Contacts): string {
  return [
    ...lines,
    line("E-mail informado", contacts.emails.invalid),
    line("Telefone informado", contacts.phones.invalid),
    line("Atividade principal", company.fullActivity === "" ? [] : [company.fullActivity]),
  ]
    .filter((text) => text !== "")
    .join("\n");
}

function organizationRow(company: Company, contacts: Contacts): Record<string, string> {
  const { phones, emails, funnel } = contacts;
  const lines = [
    line("Telefones", [...phones.landline, ...phones.mobile]),
    line("E-mail", emails.valid),
    line("Funil", funnel === "" ? [] : [funnel]),
  ];
  return {
    Nome: company.name,
    ...company.columns,
    Observações: remarks(lines, company, contacts),
  };
}

function mainPartner(partners: readonly Partner[]): Partner | undefined {
  return partners.find((p) => !p.role.toLowerCase().includes(CORPORATE_PARTNER)) ?? partners[0];
}

function pipelineRow(
  company: Company,
  contacts: Contacts,
  target: "deal" | "lead",
): Record<string, string> {
  const { partners, phones, emails, funnel } = contacts;
  const main = mainPartner(partners);
  const others = partners.filter((p) => p !== main).map(partnerText);
  const lines = [
    line("Outros sócios", others),
    line("Outros e-mails", emails.valid.slice(1)),
    line("Funil", target === "lead" && funnel !== "" ? [funnel] : []),
  ];
  return {
    Título: company.name,
    Organização: company.name,
    ...company.columns,
    Pessoa: main?.name ?? company.name,
    "E-mail": emails.valid[0] ?? "",
    Telefone: phones.landline.join(", "),
    WhatsApp: phones.mobile.join(", "),
    Origem: SOURCE_NAME,
    ...(target === "deal" ? { Funil: funnel } : {}),
    Observações: remarks(lines, company, contacts),
  };
}

export function fromRegistryExport(parsed: ParsedCsv, target: RegistryTarget): ParsedCsv {
  const rows = parsed.rows.map((raw) => {
    const cell = cellsOf(raw);
    const company = companyOf(cell);
    const contacts = contactsOf(cell);
    return target === "organization"
      ? organizationRow(company, contacts)
      : pipelineRow(company, contacts, target);
  });
  return { headers: Object.keys(rows[0] ?? {}), rows };
}
