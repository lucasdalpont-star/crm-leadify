import { describe, expect, it, vi } from "vitest";
import {
  buildSendForm,
  postWhatsAppMessage,
  type SendPayload,
  sendErrorMessage,
} from "./sendClient";

const BASE: SendPayload = {
  conversationId: "c1",
  kind: "text",
  text: "oi",
  quotedMessageId: null,
  file: null,
};

describe("buildSendForm", () => {
  it("carries only the fields that are set", () => {
    const form = buildSendForm(BASE);
    expect(form.get("conversationId")).toBe("c1");
    expect(form.get("kind")).toBe("text");
    expect(form.get("text")).toBe("oi");
    expect(form.has("quotedMessageId")).toBe(false);
    expect(form.has("file")).toBe(false);
  });

  it("attaches the file and the quoted message", () => {
    const file = new File(["abc"], "nota.ogg", { type: "audio/ogg" });
    const form = buildSendForm({ ...BASE, kind: "voice", text: null, quotedMessageId: "m1", file });
    expect(form.get("quotedMessageId")).toBe("m1");
    expect((form.get("file") as File).name).toBe("nota.ogg");
    expect(form.has("text")).toBe(false);
  });
});

describe("sendErrorMessage", () => {
  it("maps status codes and backend ids to Portuguese messages", () => {
    expect(sendErrorMessage(401, null)).toContain("sessão");
    expect(sendErrorMessage(429, null)).toContain("Muitos envios");
    expect(sendErrorMessage(403, "csrf")).toContain("desatualizada");
    expect(sendErrorMessage(409, "E_WA_009")).toContain("desconectado");
    expect(sendErrorMessage(413, "E_WA_010")).toContain("grande");
    expect(sendErrorMessage(500, "E_WA_007")).toContain("Não foi possível enviar");
  });
});

describe("postWhatsAppMessage", () => {
  it("posts multipart with the CSRF header and returns the result", async () => {
    const doFetch = vi
      .fn()
      .mockResolvedValue(Response.json({ messageId: "m9", status: "sent", error: null }));
    const out = await postWhatsAppMessage(BASE, "tok", doFetch);
    expect(out).toEqual({ ok: true, value: { messageId: "m9", status: "sent", error: null } });
    const [url, init] = doFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/whatsapp/send");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "x-csrf-token": "tok" });
    expect(init.body).toBeInstanceOf(FormData);
  });

  it("turns an HTTP error into a friendly message", async () => {
    const doFetch = vi
      .fn()
      .mockResolvedValue(Response.json({ error: "E_WA_009" }, { status: 409 }));
    const out = await postWhatsAppMessage(BASE, "tok", doFetch);
    expect(out.ok).toBe(false);
    expect(out.ok === false && out.message).toContain("desconectado");
  });

  it("reports a network failure", async () => {
    const doFetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    const out = await postWhatsAppMessage(BASE, null, doFetch);
    expect(out.ok === false && out.message).toContain("Sem conexão");
  });
});
