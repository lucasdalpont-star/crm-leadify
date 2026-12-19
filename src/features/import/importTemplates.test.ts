import { describe, expect, it } from "vitest";
import { parseCsv } from "./csvParse";
import { eligibleFields } from "./eligibleFields";
import { hasTemplate, templateColumns, templateCsv, templateFilename } from "./importTemplates";
import { suggestColumns } from "./suggestColumns";
import type { ImportTarget } from "./wizardState";

const TARGETS: ImportTarget[] = ["deal", "lead", "person", "organization"];

function autoMap(target: ImportTarget) {
  const { headers } = parseCsv(templateCsv(target));
  const mapping = suggestColumns(headers, target, "csv", eligibleFields(target, "csv"), []);
  return { headers, mapping };
}

describe("spreadsheet templates", () => {
  it.each(TARGETS)("%s: every column of the template is auto-mapped", (target) => {
    const { headers, mapping } = autoMap(target);
    expect(headers.length).toBeGreaterThan(3);
    for (const header of headers) {
      const choice = mapping[header];
      expect(choice?.field !== "" || choice?.isCustom === true, `${header} unmapped`).toBe(true);
    }
  });

  it.each(
    TARGETS,
  )("%s: the file is UTF-8 with BOM, read back by the parser, 3 example rows", (target) => {
    const csv = templateCsv(target);
    expect(csv.startsWith("﻿")).toBe(true);
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(templateColumns(target).map((c) => c.header));
    expect(parsed.rows).toHaveLength(3);
    const first = Object.values(parsed.rows[0] ?? {}).join(" ");
    expect(first).toContain("[EXEMPLO]");
  });

  it("maps the deal columns to the right fields", () => {
    const { mapping } = autoMap("deal");
    const at = (h: string) => `${mapping[h]?.entity}:${mapping[h]?.field}`;
    expect(at("Título")).toBe("deal:title");
    expect(at("Organização")).toBe("organization:name");
    expect(at("Pessoa")).toBe("person:name");
    expect(at("Telefone")).toBe("person:phones.work");
    expect(at("WhatsApp")).toBe("person:phones.mobile");
    expect(at("E-mail")).toBe("person:emails.work");
    expect(at("Valor")).toBe("deal:value");
    expect(at("Funil")).toBe("deal:pipeline");
    expect(at("Etapa")).toBe("deal:stage");
    expect(at("Origem")).toBe("deal:sourceChannel");
    expect(at("Observações")).toBe("note:body");
  });

  it("maps the organization columns to the right fields", () => {
    const { mapping } = autoMap("organization");
    expect(mapping.Nome?.field).toBe("name");
    expect(mapping.Site?.field).toBe("domain");
    expect(mapping.Cidade?.field).toBe("address.city");
  });

  it("offers a template only for the four list targets", () => {
    expect(TARGETS.every(hasTemplate)).toBe(true);
    expect(hasTemplate("activity")).toBe(false);
    expect(templateFilename("deal")).toBe("modelo-negocios.csv");
  });

  it("recognises common Portuguese headers typed without accents", () => {
    const headers = ["titulo", "empresa", "contato", "celular", "email", "etapa", "obs"];
    const mapping = suggestColumns(headers, "deal", "csv", eligibleFields("deal", "csv"), []);
    expect(mapping.titulo?.field).toBe("title");
    expect(mapping.empresa?.field).toBe("name");
    expect(mapping.contato?.entity).toBe("person");
    expect(mapping.celular?.field).toBe("phones.mobile");
    expect(mapping.email?.field).toBe("emails.work");
    expect(mapping.etapa?.field).toBe("stage");
    expect(mapping.obs?.entity).toBe("note");
  });
});
