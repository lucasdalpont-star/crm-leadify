import { describe, expect, test } from "vitest";
import { isOptOutText } from "./optout";

describe("isOptOutText", () => {
  test.each(["SAIR", " sair ", "Parar!", "PARAR.", "sáir"])("accepts %s", (text) => {
    expect(isOptOutText(text)).toBe(true);
  });
  test.each(["não quero sair de casa", "oi", "", null])("rejects %s", (text) => {
    expect(isOptOutText(text)).toBe(false);
  });
});
