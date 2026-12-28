import { describe, expect, it } from "vitest";
import { bouncedAddresses } from "./bounce";

describe("leitura de devolucao", () => {
  it("extrai o endereco de uma devolucao definitiva", () => {
    expect(bouncedAddresses("Ana@X.com.br, ERROR CODE :550 - 5.1.1 User unknown")).toContain(
      "ana@x.com.br",
    );
  });

  it("ignora atraso temporario", () => {
    expect(bouncedAddresses("delivery to ana@x.com delayed, 4.4.1, will retry")).toEqual([]);
  });
});
