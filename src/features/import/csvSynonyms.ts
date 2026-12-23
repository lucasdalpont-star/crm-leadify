import type { SynonymTarget } from "./pipedriveSynonyms";
import type { ImportTarget } from "./wizardState";

type SynonymTable = Record<string, SynonymTarget>;

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function spread(
  entity: SynonymTarget["entity"],
  field: string,
  headers: readonly string[],
): SynonymTable {
  return Object.fromEntries(headers.map((h) => [h, { entity, field }]));
}

const PERSON_PARTS: SynonymTable = {
  ...spread("person", "name", ["pessoa", "contato", "nome do contato", "nome da pessoa"]),
  ...spread("person", "firstName", ["primeiro nome", "first name"]),
  ...spread("person", "lastName", ["sobrenome", "ultimo nome", "last name"]),
  ...spread("person", "emails.work", [
    "email",
    "e-mail",
    "e mail",
    "email comercial",
    "email profissional",
    "email principal",
    "emails",
    "e-mails",
  ]),
  ...spread("person", "emails.home", ["email pessoal"]),
  ...spread("person", "phones.work", [
    "telefone",
    "tel",
    "fone",
    "telefone comercial",
    "telefone fixo",
    "telefones",
    "fones",
    "phone",
  ]),
  ...spread("person", "phones.mobile", [
    "celular",
    "celulares",
    "whatsapp",
    "whats",
    "zap",
    "wpp",
    "telefone celular",
    "telefone/whatsapp",
    "telefone whatsapp",
    "whatsapp/telefone",
  ]),
};

const ORG_PARTS: SynonymTable = {
  ...spread("organization", "name", [
    "empresa",
    "organizacao",
    "nome da empresa",
    "nome da organizacao",
    "razao social",
    "nome fantasia",
    "cliente",
  ]),
  ...spread("organization", "domain", [
    "site",
    "website",
    "web site",
    "dominio",
    "site da empresa",
    "url",
  ]),
  ...spread("organization", "industry", ["setor", "segmento", "ramo", "nicho", "industria"]),
  ...spread("organization", "linkedinUrl", ["linkedin", "linkedin da empresa"]),
  ...spread("organization", "employeeCount", ["funcionarios", "numero de funcionarios"]),
  ...spread("organization", "address.city", ["cidade", "municipio"]),
  ...spread("organization", "address.region", ["estado", "uf"]),
  ...spread("organization", "address.postal", ["cep"]),
  ...spread("organization", "address.country", ["pais"]),
  ...spread("organization", "address.street", ["endereco", "rua", "logradouro"]),
};

const NOTE_PARTS: SynonymTable = spread("note", "body", [
  "observacoes",
  "observacao",
  "obs",
  "notas",
  "nota",
  "comentarios",
  "comentario",
  "anotacoes",
  "descricao",
]);

const BASE: SynonymTable = { ...PERSON_PARTS, ...ORG_PARTS, ...NOTE_PARTS };

const DEAL_OR_LEAD = (entity: "deal" | "lead"): SynonymTable => ({
  ...spread(entity, "title", [
    "titulo",
    "titulo do negocio",
    "negocio",
    "nome do negocio",
    "oportunidade",
    "titulo do lead",
    "nome do lead",
  ]),
  ...spread(entity, "value", ["valor", "valor do negocio", "preco", "valor estimado"]),
  ...spread(entity, "expectedCloseDate", [
    "previsao de fechamento",
    "data prevista",
    "data prevista de fechamento",
  ]),
  ...spread(entity, "sourceChannel", ["origem", "canal", "fonte", "canal de origem"]),
});

const DEAL: SynonymTable = {
  ...BASE,
  ...DEAL_OR_LEAD("deal"),
  ...spread("deal", "pipeline", ["funil", "pipeline"]),
  ...spread("deal", "stage", ["etapa", "fase", "estagio", "etapa do funil"]),
};

const LEAD: SynonymTable = { ...BASE, ...DEAL_OR_LEAD("lead") };

const PERSON: SynonymTable = {
  ...BASE,
  ...spread("person", "name", ["nome", "nome completo"]),
};

const ORGANIZATION: SynonymTable = {
  ...BASE,
  ...spread("organization", "name", ["nome", "nome completo"]),
};

export const CSV_SYNONYMS: Partial<Record<ImportTarget, SynonymTable>> = {
  deal: DEAL,
  lead: LEAD,
  person: PERSON,
  organization: ORGANIZATION,
};

export function csvSynonymFor(target: ImportTarget, header: string): SynonymTarget | undefined {
  const table = CSV_SYNONYMS[target];
  const key = stripAccents(header.trim().toLowerCase().replace(/\s+/g, " "));
  if (table === undefined || !Object.hasOwn(table, key)) return undefined;
  return table[key];
}
