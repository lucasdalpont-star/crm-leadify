import { describe, expect, test } from "vitest";
import { detectDelimiter, findNameHeader, findPhoneHeader, parseSheetCsv } from "./csv";
import { prepareSheet } from "./prepare";
import { buildTemplateCsv } from "./sheetTemplate";

describe("parseSheetCsv", () => {
  test("reads comma, semicolon and tab files", () => {
    expect(detectDelimiter("a,b")).toBe(",");
    expect(detectDelimiter("a;b;c")).toBe(";");
    expect(detectDelimiter("a\tb")).toBe("\t");
    expect(parseSheetCsv("telefone;nome\n11999998888;Ana\n").rows).toEqual([
      { telefone: "11999998888", nome: "Ana" },
    ]);
  });

  test("handles BOM, quotes, CRLF and blank lines", () => {
    const sheet = parseSheetCsv('﻿telefone,nome\r\n"11 99999-8888","Silva, ""Zé"""\r\n\r\n');
    expect(sheet.headers).toEqual(["telefone", "nome"]);
    expect(sheet.rows).toEqual([{ telefone: "11 99999-8888", nome: 'Silva, "Zé"' }]);
  });

  test("returns empty data for empty input", () => {
    expect(parseSheetCsv("")).toEqual({ headers: [], rows: [] });
  });

  test("finds phone and name columns by common names", () => {
    expect(findPhoneHeader(["Nome", "Celular"])).toBe("Celular");
    expect(findPhoneHeader(["Nome"])).toBeNull();
    expect(findNameHeader(["Telefone", "Nome"])).toBe("Nome");
  });
});

describe("prepareSheet", () => {
  test("separates valid, invalid, duplicate and opted out rows", () => {
    const sheet = parseSheetCsv(
      [
        "telefone,nome,cidade",
        "11999998888,Ana,Recife",
        "(11) 99999-8888,Ana de novo,Recife",
        "123,Bruno,Natal",
        "21988880002,Carla,Rio",
      ].join("\n"),
    );
    const result = prepareSheet(sheet, new Set(["552188880002"]));
    expect(result.recipients.map((r) => [r.phone, r.optedOut])).toEqual([
      ["5511999998888", false],
      ["5521988880002", true],
    ]);
    expect(result.invalid).toEqual([
      { line: 4, raw: "123", reason: "Quantidade de dígitos inválida" },
    ]);
    expect(result.duplicates.map((d) => d.line)).toEqual([3]);
    expect(result.recipients[0]?.variables).toMatchObject({ nome: "Ana", cidade: "Recife" });
  });

  test("flags a missing phone column", () => {
    expect(prepareSheet(parseSheetCsv("nome\nAna"), new Set()).missingPhoneColumn).toBe(true);
  });

  test("marks opted out contacts using the canonical key", () => {
    const sheet = parseSheetCsv("telefone\n11999998888");
    const key = prepareSheet(sheet, new Set()).recipients[0]?.phoneKey ?? "";
    expect(prepareSheet(sheet, new Set([key])).recipients[0]?.optedOut).toBe(true);
  });
});

describe("downloadable template", () => {
  test("starts with BOM and is read exactly by the parser", () => {
    const csv = buildTemplateCsv();
    expect(csv.startsWith("﻿")).toBe(true);
    const sheet = parseSheetCsv(csv);
    expect(sheet.headers).toEqual(["telefone", "nome"]);
    expect(sheet.rows).toHaveLength(3);
    const prepared = prepareSheet(sheet, new Set());
    expect(prepared.invalid).toEqual([]);
    expect(prepared.duplicates).toEqual([]);
    expect(prepared.recipients.map((r) => r.phone)).toEqual([
      "5511999990001",
      "5521988880002",
      "5531977770003",
    ]);
    expect(prepared.recipients[0]?.name).toBe("Maria (exemplo)");
  });
});
