import { expect, it } from "vitest";
import { parseCsv } from "./csvParse";
import { eligibleFields } from "./eligibleFields";
import { fromRegistryExport, isRegistryExport } from "./registryExport";
import { suggestColumns } from "./suggestColumns";

const HEADER =
  "CNPJ,Razao Social,Nome Fantasia,Rua/Avenida,Numero,CEP,Bairro,Municipio,UF,Data de Abertura,Telefones,E-mail,Capital Social,Data da Consulta,Socios,FUNIL";

function sheet(overrides: Record<string, string> = {}) {
  const base: Record<string, string> = {
    CNPJ: "1234567000199",
    "Razao Social": "TINTAS DA SERRA E FILHOS LTDA",
    "Nome Fantasia": "CASA DAS CORES",
    "Rua/Avenida": "RUA DAS ACACIAS",
    Numero: "SN",
    CEP: "1310100",
    Bairro: "JARDIM DO LAGO",
    Municipio: "SANTA LUZ",
    UF: "SP",
    "Data de Abertura": "2001-02-03",
    Telefones: "11-33334444,11-987654321",
    "E-mail": "CONTATO@EXEMPLO.COM.BR",
    "Capital Social": "50000.00",
    "Data da Consulta": "2026-01-02 10:11:12",
    Socios: "Sócio-Administrador - MARIA DA SILVA, Sócio - JOAO DOS SANTOS",
    FUNIL: "OUTBOUND - TINTAS",
    ...overrides,
  };
  return { headers: HEADER.split(","), rows: [base] };
}

function rowOf(overrides: Record<string, string> = {}, target: "deal" | "organization" = "deal") {
  return fromRegistryExport(sheet(overrides), target).rows[0] ?? {};
}

it("recognizes the registry export by its headers", () => {
  expect(isRegistryExport(HEADER.split(","))).toBe(true);
  expect(isRegistryExport(parseCsv("Nome,E-mail\na,b").headers)).toBe(false);
});

it("turns a company row into the columns of a deal", () => {
  expect(rowOf()).toEqual({
    Título: "Casa das Cores",
    Organização: "Casa das Cores",
    "Endereço: rua": "Rua das Acacias, Jardim do Lago",
    "Endereço: número": "S/N",
    CEP: "01310-100",
    Cidade: "Santa Luz",
    Estado: "SP",
    Setor: "",
    CNPJ: "01.234.567/0001-99",
    "Razão social (cadastro)": "Tintas da Serra e Filhos LTDA",
    "Capital social": "50000.00",
    "Data de abertura": "2001-02-03",
    "Data da consulta": "2026-01-02 10:11:12",
    Sócios: "Maria da Silva (Sócio-Administrador), Joao dos Santos (Sócio)",
    Pessoa: "Maria da Silva",
    "E-mail": "contato@exemplo.com.br",
    Telefone: "(11) 3333-4444",
    WhatsApp: "(11) 98765-4321",
    Origem: "Outbound",
    Funil: "OUTBOUND - TINTAS",
    Observações: "Outros sócios: Joao dos Santos (Sócio)",
  });
});

it("uses the legal name without a trade name, and as the contact without partners", () => {
  const row = rowOf({ "Nome Fantasia": "", Socios: "" });
  expect(row.Título).toBe("Tintas da Serra e Filhos LTDA");
  expect(row.Pessoa).toBe("Tintas da Serra e Filhos LTDA");
});

it("drops placeholder phones and e-mails", () => {
  for (const email of ["XX@XXX.XXX", "XX@XXX.XX"]) {
    const row = rowOf({ Telefones: "99-999999999", "E-mail": email });
    expect([row["E-mail"], row.Telefone, row.WhatsApp, row.Observações]).toEqual([
      "",
      "",
      "",
      "Outros sócios: Joao dos Santos (Sócio)",
    ]);
  }
});

it("keeps a malformed e-mail or phone as a remark instead of failing the row", () => {
  const row = rowOf({ "E-mail": "NOME@@EXEMPLO.COM", Telefones: "123", Socios: "" });
  expect(row["E-mail"]).toBe("");
  expect(row.Observações).toBe("E-mail informado: nome@@exemplo.com\nTelefone informado: 123");
});

it("gives an organization sheet company columns and keeps contacts as a remark", () => {
  const row = rowOf({}, "organization");
  expect(row.Nome).toBe("Casa das Cores");
  expect(row.Pessoa).toBeUndefined();
  expect(row["E-mail"]).toBeUndefined();
  expect(row.Observações).toBe(
    [
      "Telefones: (11) 3333-4444, (11) 98765-4321",
      "E-mail: contato@exemplo.com.br",
      "Funil: OUTBOUND - TINTAS",
    ].join("\n"),
  );
});

it("accepts the older export with Logradouro, Complemento and main activity", () => {
  const activity = `COMERCIO VAREJISTA DE ${"TINTAS ".repeat(20)}`.trim();
  const parsed = fromRegistryExport(
    {
      headers: [
        "CNPJ",
        "Razao Social",
        "Socios",
        "Logradouro",
        "Complemento",
        "Descricao da Atividade Principal",
      ],
      rows: [
        {
          CNPJ: "11222333000144",
          "Razao Social": "EMPRESA ALFA ME",
          Socios: "",
          Logradouro: "AVENIDA BRASIL",
          Complemento: "SALA 2",
          "Descricao da Atividade Principal": activity,
          "Situacao Cadastral": "ATIVA",
        },
      ],
    },
    "lead",
  );
  const row = parsed.rows[0] ?? {};
  expect(row["Endereço: rua"]).toBe("Avenida Brasil, Sala 2");
  expect(row.Setor).toHaveLength(100);
  expect(row.Observações).toBe(`Atividade principal: ${activity}`);
  expect(row.Funil).toBeUndefined();
});

it("maps a plural phone header without the registry format", () => {
  const columns = suggestColumns(
    ["Telefones", "E-mails"],
    "deal",
    "csv",
    eligibleFields("deal", "csv"),
  );
  expect(columns.Telefones).toMatchObject({ entity: "person", field: "phones.work" });
  expect(columns["E-mails"]).toMatchObject({ entity: "person", field: "emails.work" });
});

it.each([
  "deal",
  "lead",
  "organization",
] as const)("arrives at the %s mapping screen with every column filled in", (target) => {
  const { headers } = fromRegistryExport(sheet(), target);
  const columns = suggestColumns(headers, target, "csv", eligibleFields(target, "csv"));
  expect(headers.filter((h) => columns[h]?.field === "")).toEqual([]);
});
