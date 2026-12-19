import { describe, expect, test } from "vitest";
import {
  recipientVariables,
  renderTemplate,
  templateVariables,
  unknownVariables,
  variableKey,
} from "./template";

describe("variables", () => {
  test("normalizes keys ignoring case and accents", () => {
    expect(variableKey(" Nome Completo ")).toBe("nome_completo");
    expect(variableKey("Cidade/UF")).toBe("cidade_uf");
    expect(variableKey("Endereço")).toBe("endereco");
  });

  test("lists used variables once", () => {
    expect(templateVariables("Oi {{nome}}, {{ Nome }} e {{cidade}}")).toEqual(["nome", "cidade"]);
  });

  test("renders values and leaves empty text for missing ones", () => {
    const variables = recipientVariables({ Nome: "Maria Silva", Cidade: "Recife" }, "Maria Silva");
    expect(renderTemplate("Oi {{nome}} ({{primeiro_nome}}) de {{cidade}}{{x}}!", variables)).toBe(
      "Oi Maria Silva (Maria) de Recife!",
    );
  });

  test("reports variables missing from the sheet", () => {
    expect(unknownVariables("{{nome}} {{primeiro_nome}} {{foo}}", ["telefone", "Nome"])).toEqual([
      "foo",
    ]);
  });
});
