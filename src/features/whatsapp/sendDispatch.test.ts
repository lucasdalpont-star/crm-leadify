import { describe, expect, test } from "vitest";
import { ok } from "@/types/result";
import type { EvolutionClient } from "./evolutionClient";
import { dispatchSend } from "./sendDispatch";

function recorder() {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const reply = ok({ waMessageId: "W1", remoteJid: null });
  const evo = new Proxy(
    {},
    {
      get: (_t, method: string) => (args: Record<string, unknown>) => {
        calls.push({ method, args });
        return Promise.resolve(reply);
      },
    },
  ) as EvolutionClient;
  return { evo, calls };
}

const signal = new AbortController().signal;
const base = { instanceName: "leadify-a", number: "5511999998888", quoted: null };
const bytes = Buffer.from("hello");

describe("dispatchSend", () => {
  test("text goes through sendText", async () => {
    const { evo, calls } = recorder();
    await dispatchSend(evo, { ...base, kind: "text", text: " oi ", file: null }, signal);
    expect(calls[0]).toMatchObject({
      method: "sendText",
      args: { text: "oi", number: "5511999998888" },
    });
  });

  test("voice notes use sendAudio with base64", async () => {
    const { evo, calls } = recorder();
    await dispatchSend(
      evo,
      { ...base, kind: "voice", text: null, file: { bytes, mime: "audio/ogg", name: "v.ogg" } },
      signal,
    );
    expect(calls[0]).toMatchObject({
      method: "sendAudio",
      args: { base64: bytes.toString("base64") },
    });
  });

  test("stickers use sendSticker", async () => {
    const { evo, calls } = recorder();
    await dispatchSend(
      evo,
      { ...base, kind: "sticker", text: null, file: { bytes, mime: "image/webp", name: "s.webp" } },
      signal,
    );
    expect(calls[0]?.method).toBe("sendSticker");
  });

  test.each([
    "image",
    "video",
    "gif",
    "audio",
    "document",
  ] as const)("%s goes through sendMedia keeping kind and caption", async (kind) => {
    const { evo, calls } = recorder();
    await dispatchSend(
      evo,
      { ...base, kind, text: "legenda", file: { bytes, mime: "x/y", name: "f.bin" } },
      signal,
    );
    expect(calls[0]).toMatchObject({
      method: "sendMedia",
      args: { media: { kind, caption: "legenda", fileName: "f.bin", mimetype: "x/y" } },
    });
  });

  test("an empty caption becomes null", async () => {
    const { evo, calls } = recorder();
    await dispatchSend(
      evo,
      { ...base, kind: "image", text: "  ", file: { bytes, mime: "image/png", name: "a.png" } },
      signal,
    );
    expect(calls[0]).toMatchObject({ args: { media: { caption: null } } });
  });
});
