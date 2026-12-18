import { describe, expect, test } from "vitest";
import { WHATSAPP_OUTBOUND_MAX_BYTES, WHATSAPP_TEXT_MAX } from "@/constants/whatsapp";
import { validateSendInput } from "./sendValidation";
import type { WhatsAppSendInput } from "./types";

function input(overrides: Partial<WhatsAppSendInput>): WhatsAppSendInput {
  return {
    conversationId: "c",
    kind: "text",
    text: "oi",
    quotedMessageId: null,
    file: null,
    ...overrides,
  };
}

const file = (mime: string, size = 10) => ({ bytes: Buffer.alloc(size, 1), mime, name: "f" });

describe("validateSendInput", () => {
  test("accepts text", () => {
    expect(validateSendInput(input({})).ok).toBe(true);
  });
  test("rejects empty and oversized text", () => {
    expect(validateSendInput(input({ text: "   " })).ok).toBe(false);
    expect(validateSendInput(input({ text: "a".repeat(WHATSAPP_TEXT_MAX + 1) })).ok).toBe(false);
  });
  test("text cannot carry a file", () => {
    expect(validateSendInput(input({ file: file("image/png") })).ok).toBe(false);
  });
  test("media needs a file with the right mime", () => {
    expect(validateSendInput(input({ kind: "image", text: null })).ok).toBe(false);
    expect(validateSendInput(input({ kind: "image", file: file("image/png") })).ok).toBe(true);
    expect(validateSendInput(input({ kind: "image", file: file("application/pdf") })).ok).toBe(
      false,
    );
    expect(validateSendInput(input({ kind: "gif", file: file("video/mp4") })).ok).toBe(true);
    expect(validateSendInput(input({ kind: "voice", file: file("audio/ogg") })).ok).toBe(true);
    expect(validateSendInput(input({ kind: "document", file: file("application/pdf") })).ok).toBe(
      true,
    );
  });
  test("a caption is allowed with media", () => {
    expect(
      validateSendInput(input({ kind: "image", text: "legenda", file: file("image/png") })).ok,
    ).toBe(true);
  });
  test("enforces the per kind size limit", () => {
    const tooBig = file("image/png", WHATSAPP_OUTBOUND_MAX_BYTES.sticker + 1);
    expect(validateSendInput(input({ kind: "sticker", file: tooBig })).ok).toBe(false);
    expect(validateSendInput(input({ kind: "sticker", file: file("image/webp", 100) })).ok).toBe(
      true,
    );
  });
  test("rejects empty files", () => {
    expect(
      validateSendInput(input({ kind: "document", file: file("application/pdf", 0) })).ok,
    ).toBe(false);
  });
});
