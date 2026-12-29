import { describe, expect, test } from "vitest";
import { ERROR_IDS } from "@/constants/errorIds";
import { makeEvolutionClient } from "./evolutionClient";
import type { FetchLike } from "./evolutionHttp";

interface Call {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  body: unknown;
}

function fakeFetch(
  respond: (call: Call) => { status?: number; body: unknown } | "throw",
  calls: Call[],
): FetchLike {
  return (input, init) => {
    const call: Call = {
      url: input,
      method: init.method,
      headers: init.headers as Record<string, string>,
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const out = respond(call);
    if (out === "throw") return Promise.reject(new TypeError("fetch failed"));
    return Promise.resolve(
      new Response(JSON.stringify(out.body), {
        status: out.status ?? 200,
        headers: { "content-type": "application/json" },
      }),
    );
  };
}

const signal = () => new AbortController().signal;

function clientWith(respond: Parameters<typeof fakeFetch>[0]) {
  const calls: Call[] = [];
  const client = makeEvolutionClient({
    baseUrl: "https://evo.test",
    apiKey: "global-key",
    instancePrefix: "leadify",
    fetch: fakeFetch(respond, calls),
  });
  return { client, calls };
}

const sent = { body: { key: { id: "ABC", remoteJid: "5511999998888@s.whatsapp.net" } } };

describe("createInstance", () => {
  test("posts the webhook and events and returns token and qr", async () => {
    const { client, calls } = clientWith(() => ({
      status: 201,
      body: {
        instance: { instanceName: "leadify-a1" },
        hash: "tok-1",
        qrcode: { base64: "data:image/png;base64,AAA", code: "2@x", pairingCode: null },
      },
    }));
    const r = await client.createInstance(
      { instanceName: "leadify-a1", webhookUrl: "https://crm.test/hook" },
      signal(),
    );
    expect(r.ok && r.value.token).toBe("tok-1");
    expect(r.ok && r.value.qr.base64).toBe("data:image/png;base64,AAA");
    expect(calls[0]?.url).toBe("https://evo.test/instance/create");
    expect(calls[0]?.headers.apikey).toBe("global-key");
    const body = calls[0]?.body as Record<string, unknown>;
    expect(body.integration).toBe("WHATSAPP-BAILEYS");
    expect(body.webhook).toMatchObject({
      url: "https://crm.test/hook",
      byEvents: false,
      base64: false,
      events: [
        "MESSAGES_UPSERT",
        "MESSAGES_UPDATE",
        "MESSAGES_EDITED",
        "MESSAGES_DELETE",
        "CONNECTION_UPDATE",
        "QRCODE_UPDATED",
        "SEND_MESSAGE",
      ],
    });
  });

  test("accepts hash as an object", async () => {
    const { client } = clientWith(() => ({
      body: { instance: { instanceName: "leadify-a1" }, hash: { apikey: "tok-2" } },
    }));
    const r = await client.createInstance(
      { instanceName: "leadify-a1", webhookUrl: "u" },
      signal(),
    );
    expect(r.ok && r.value.token).toBe("tok-2");
  });
});

describe("prefix guard", () => {
  test("refuses any instance without the prefix before calling the network", async () => {
    const { client, calls } = clientWith(() => ({ body: {} }));
    const results = await Promise.all([
      client.deleteInstance("other-instance", signal()),
      client.logout("other-instance", signal()),
      client.connect("leadifyx", signal()),
      client.sendText({ instanceName: "prod", number: "5511", text: "oi", quoted: null }, signal()),
    ]);
    for (const r of results) expect(!r.ok && r.error.id).toBe(ERROR_IDS.WA_INPUT_INVALID);
    expect(calls).toHaveLength(0);
  });
});

describe("instance lifecycle", () => {
  test("connect returns the qr", async () => {
    const { client, calls } = clientWith(() => ({
      body: { base64: "data:image/png;base64,QQ", code: "c", count: 1 },
    }));
    const r = await client.connect("leadify-a1", signal());
    expect(r.ok && r.value.base64).toBe("data:image/png;base64,QQ");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("https://evo.test/instance/connect/leadify-a1");
  });

  test("connectionState maps the state", async () => {
    const { client } = clientWith(() => ({
      body: { instance: { instanceName: "leadify-a1", state: "open" } },
    }));
    const r = await client.connectionState("leadify-a1", signal());
    expect(r.ok && r.value).toBe("open");
  });

  test("logout and delete use DELETE", async () => {
    const { client, calls } = clientWith(() => ({ body: { status: "SUCCESS" } }));
    await client.logout("leadify-a1", signal());
    await client.deleteInstance("leadify-a1", signal());
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "DELETE https://evo.test/instance/logout/leadify-a1",
      "DELETE https://evo.test/instance/delete/leadify-a1",
    ]);
  });

  test("setWebhook nests the config under webhook", async () => {
    const { client, calls } = clientWith(() => ({ body: {} }));
    await client.setWebhook({ instanceName: "leadify-a1", webhookUrl: "https://h" }, signal());
    expect(calls[0]?.url).toBe("https://evo.test/webhook/set/leadify-a1");
    expect(calls[0]?.body).toMatchObject({ webhook: { enabled: true, url: "https://h" } });
  });
});

describe("sending", () => {
  test("sendText posts number text and quoted", async () => {
    const { client, calls } = clientWith(() => sent);
    const r = await client.sendText(
      {
        instanceName: "leadify-a1",
        number: "5511999998888",
        text: "oi",
        quoted: { waMessageId: "Q1", remoteJid: "j", fromMe: false, text: "antes" },
      },
      signal(),
    );
    expect(r.ok && r.value.waMessageId).toBe("ABC");
    expect(calls[0]?.url).toBe("https://evo.test/message/sendText/leadify-a1");
    expect(calls[0]?.body).toEqual({
      number: "5511999998888",
      text: "oi",
      quoted: {
        key: { id: "Q1", remoteJid: "j", fromMe: false },
        message: { conversation: "antes" },
      },
    });
  });

  test("sendMedia sends an image with caption", async () => {
    const { client, calls } = clientWith(() => sent);
    await client.sendMedia(
      {
        instanceName: "leadify-a1",
        media: {
          number: "5511",
          kind: "image",
          base64: "QUJD",
          mimetype: "image/png",
          fileName: "a.png",
          caption: "foto",
          quoted: null,
        },
      },
      signal(),
    );
    expect(calls[0]?.url).toBe("https://evo.test/message/sendMedia/leadify-a1");
    expect(calls[0]?.body).toEqual({
      number: "5511",
      mediatype: "image",
      mimetype: "image/png",
      fileName: "a.png",
      media: "QUJD",
      caption: "foto",
    });
  });

  test("a gif goes as video with gifPlayback", async () => {
    const { client, calls } = clientWith(() => sent);
    await client.sendMedia(
      {
        instanceName: "leadify-a1",
        media: {
          number: "5511",
          kind: "gif",
          base64: "R0lG",
          mimetype: "video/mp4",
          fileName: "a.mp4",
          caption: null,
          quoted: null,
        },
      },
      signal(),
    );
    expect(calls[0]?.body).toMatchObject({ mediatype: "video", gifPlayback: true });
  });

  test("a document keeps the file name", async () => {
    const { client, calls } = clientWith(() => sent);
    await client.sendMedia(
      {
        instanceName: "leadify-a1",
        media: {
          number: "5511",
          kind: "document",
          base64: "UERG",
          mimetype: "application/pdf",
          fileName: "contrato.pdf",
          caption: null,
          quoted: null,
        },
      },
      signal(),
    );
    expect(calls[0]?.body).toMatchObject({ mediatype: "document", fileName: "contrato.pdf" });
  });

  test("sendAudio uses the voice note endpoint", async () => {
    const { client, calls } = clientWith(() => sent);
    await client.sendAudio(
      { instanceName: "leadify-a1", number: "5511", base64: "T0dH", quoted: null },
      signal(),
    );
    expect(calls[0]?.url).toBe("https://evo.test/message/sendWhatsAppAudio/leadify-a1");
    expect(calls[0]?.body).toEqual({ number: "5511", audio: "T0dH" });
  });

  test("sendSticker and sendReaction", async () => {
    const { client, calls } = clientWith(() => sent);
    await client.sendSticker(
      {
        instanceName: "leadify-a1",
        number: "5511",
        base64: "V0VC",
        alreadyWebp: false,
        quoted: null,
      },
      signal(),
    );
    await client.sendReaction(
      {
        instanceName: "leadify-a1",
        key: { remoteJid: "j", fromMe: false, id: "M1" },
        emoji: "👍",
      },
      signal(),
    );
    expect(calls[0]?.body).toEqual({ number: "5511", sticker: "V0VC" });
    expect(calls[1]?.url).toBe("https://evo.test/message/sendReaction/leadify-a1");
    expect(calls[1]?.body).toEqual({
      key: { remoteJid: "j", fromMe: false, id: "M1" },
      reaction: "👍",
    });
  });

  test("a sticker that is already webp is sent without conversion", async () => {
    const { client, calls } = clientWith(() => sent);
    await client.sendSticker(
      {
        instanceName: "leadify-a1",
        number: "5511",
        base64: "V0VC",
        alreadyWebp: true,
        quoted: null,
      },
      signal(),
    );
    expect(calls[0]?.body).toEqual({ number: "5511", sticker: "V0VC", notConvertSticker: true });
  });

  test("a response without a message id is a parse failure", async () => {
    const { client } = clientWith(() => ({ body: { ok: true } }));
    const r = await client.sendText(
      { instanceName: "leadify-a1", number: "5511", text: "x", quoted: null },
      signal(),
    );
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.WA_EVOLUTION_PARSE_FAILED);
  });
});

describe("chat helpers", () => {
  test("getBase64FromMediaMessage", async () => {
    const { client, calls } = clientWith(() => ({
      body: { base64: "QUJD", mimetype: "image/jpeg", fileName: "x.jpg" },
    }));
    const r = await client.getBase64FromMediaMessage(
      { instanceName: "leadify-a1", waMessageId: "M9" },
      signal(),
    );
    expect(r.ok && r.value).toEqual({ base64: "QUJD", mimetype: "image/jpeg", fileName: "x.jpg" });
    expect(calls[0]?.body).toEqual({ message: { key: { id: "M9" } } });
  });

  test("updateMessage and deleteForEveryone use the v2.3.7 routes", async () => {
    const { client, calls } = clientWith(() => ({ body: {} }));
    const key = { remoteJid: "j", fromMe: true, id: "M1" };
    await client.updateMessage(
      { instanceName: "leadify-a1", number: "j", key, text: "novo" },
      signal(),
    );
    await client.deleteForEveryone({ instanceName: "leadify-a1", key }, signal());
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST https://evo.test/chat/updateMessage/leadify-a1",
      "DELETE https://evo.test/chat/deleteMessageForEveryone/leadify-a1",
    ]);
    expect(calls.map((c) => c.body)).toEqual([{ number: "j", key, text: "novo" }, key]);
  });

  test("markRead and fetchProfilePicture", async () => {
    const { client, calls } = clientWith((c) =>
      c.url.includes("fetchProfilePictureUrl")
        ? { body: { wuid: "x", profilePictureUrl: "https://pp" } }
        : { body: { message: "ok" } },
    );
    await client.markRead(
      {
        instanceName: "leadify-a1",
        keys: [{ remoteJid: "j", fromMe: false, id: "M1" }],
      },
      signal(),
    );
    const pic = await client.fetchProfilePicture(
      { instanceName: "leadify-a1", number: "5511" },
      signal(),
    );
    expect(calls[0]?.body).toEqual({ readMessages: [{ remoteJid: "j", fromMe: false, id: "M1" }] });
    expect(pic.ok && pic.value).toBe("https://pp");
  });
});

describe("failures", () => {
  test("401 is unauthorized", async () => {
    const { client } = clientWith(() => ({ status: 401, body: { error: "Unauthorized" } }));
    const r = await client.connect("leadify-a1", signal());
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.WA_EVOLUTION_UNAUTHORIZED);
  });

  test("500 is an http failure with the detail and without secrets", async () => {
    const { client } = clientWith(() => ({
      status: 500,
      body: { response: { message: ["boom"] } },
    }));
    const r = await client.connect("leadify-a1", signal());
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.WA_EVOLUTION_HTTP_FAILED);
    expect(!r.ok && JSON.stringify(r.error.context)).not.toContain("global-key");
    expect(!r.ok && r.error.context?.detail).toBe("boom");
  });

  test("network error is typed", async () => {
    const { client } = clientWith(() => "throw");
    const r = await client.connect("leadify-a1", signal());
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.WA_EVOLUTION_NETWORK_FAILED);
  });

  test("an aborted caller signal throws instead of returning an error", async () => {
    const { client } = clientWith(() => "throw");
    const controller = new AbortController();
    controller.abort();
    await expect(client.connect("leadify-a1", controller.signal)).rejects.toThrow();
  });
});
