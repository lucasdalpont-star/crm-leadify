import { describe, expect, it } from "vitest";
import { previewText, previewType } from "./preview";

describe("previewType", () => {
  it("recognises the placeholders written by the backend", () => {
    expect(previewType("Imagem")).toBe("image");
    expect(previewType("Mensagem de voz")).toBe("voice");
    expect(previewType("Documento")).toBe("document");
    expect(previewType("Figurinha")).toBe("sticker");
    expect(previewType("Localização")).toBe("location");
  });

  it("returns null for ordinary text and null", () => {
    expect(previewType("Oi, tudo bem?")).toBeNull();
    expect(previewType(null)).toBeNull();
  });
});

describe("previewText", () => {
  it("collapses whitespace and falls back to the empty label", () => {
    expect(previewText("a\n  b", "vazio")).toBe("a b");
    expect(previewText("   ", "vazio")).toBe("vazio");
    expect(previewText(null, "vazio")).toBe("vazio");
  });
});
