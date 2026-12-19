import { describe, expect, it } from "vitest";
import { dealImportRowSchema, leadImportRowSchema } from "./importRowSchemas";

describe("list imports in Portuguese", () => {
  it.each([
    ["1500", 1500],
    ["1500,50", 1500.5],
    ["1.500,50", 1500.5],
    ["R$ 1.500,50", 1500.5],
    ["1.500", 1500],
    ["12.5", 12.5],
  ])("reads the value %s", (text, expected) => {
    const parsed = dealImportRowSchema.parse({ title: "x", value: text });
    expect(parsed.value).toBe(expected);
  });

  it.each([
    ["Outbound", "outbound"],
    ["outbound", "outbound"],
    ["Indicação", "referral"],
    ["Evento", "event"],
    ["Anúncio", "advertising"],
    ["Marketing campaign", "campaign"],
    ["web form", "web_form"],
  ])("reads the origin %s", (text, key) => {
    expect(dealImportRowSchema.parse({ title: "x", sourceChannel: text }).sourceChannel).toBe(key);
    expect(leadImportRowSchema.parse({ title: "x", sourceChannel: text }).sourceChannel).toBe(key);
  });

  it("rejects an origin it does not know", () => {
    expect(dealImportRowSchema.safeParse({ title: "x", sourceChannel: "marte" }).success).toBe(
      false,
    );
  });

  it("leaves origin empty when the column is missing", () => {
    expect(dealImportRowSchema.parse({ title: "x" }).sourceChannel).toBeNull();
  });
});
