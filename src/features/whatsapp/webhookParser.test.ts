import { describe, expect, test } from "vitest";
import { normalizeEventName, parseWebhook } from "./webhookParser";

const JID = "5511999998888@s.whatsapp.net";

function upsert(message: unknown, key: Record<string, unknown> = {}, extra: object = {}) {
  return {
    event: "messages.upsert",
    instance: "leadify-a1",
    data: {
      key: { remoteJid: JID, fromMe: false, id: "MSG1", ...key },
      pushName: "Maria",
      messageTimestamp: 1_760_000_000,
      message,
      ...extra,
    },
  };
}

function single(body: unknown) {
  const parsed = parseWebhook(body);
  if (parsed.kind !== "messages") throw new Error(`expected messages, got ${parsed.kind}`);
  const [first] = parsed.messages;
  if (first === undefined) throw new Error("no message");
  return first;
}

describe("event names", () => {
  test("normalizes upper snake and dashed names", () => {
    expect(normalizeEventName("MESSAGES_UPSERT")).toBe("messages.upsert");
    expect(normalizeEventName("messages-update")).toBe("messages.update");
    expect(normalizeEventName("SEND_MESSAGE")).toBe("send.message");
  });
});

describe("text messages", () => {
  test("plain conversation with emoji", () => {
    const m = single(upsert({ conversation: "Oi tudo bem? 😀" }));
    expect(m).toMatchObject({
      type: "text",
      text: "Oi tudo bem? 😀",
      waMessageId: "MSG1",
      remoteJid: JID,
      fromMe: false,
      isGroup: false,
      pushName: "Maria",
      contactPhone: "5511999998888",
      hasMedia: false,
    });
    expect(m.sentAt.toISOString()).toBe(new Date(1_760_000_000_000).toISOString());
  });

  test("extended text with a quoted message", () => {
    const m = single(
      upsert({
        extendedTextMessage: { text: "respondendo", contextInfo: { stanzaId: "OLD1" } },
      }),
    );
    expect(m).toMatchObject({ type: "text", text: "respondendo", quotedWaMessageId: "OLD1" });
  });

  test("ephemeral wrapper is unwrapped", () => {
    const m = single(upsert({ ephemeralMessage: { message: { conversation: "efemera" } } }));
    expect(m).toMatchObject({ type: "text", text: "efemera" });
  });

  test("view once image keeps its caption", () => {
    const m = single(
      upsert({
        viewOnceMessageV2: {
          message: { imageMessage: { caption: "so uma vez", mimetype: "image/jpeg" } },
        },
      }),
    );
    expect(m).toMatchObject({ type: "image", text: "so uma vez" });
  });

  test("button reply becomes text", () => {
    const m = single(upsert({ buttonsResponseMessage: { selectedDisplayText: "Sim" } }));
    expect(m).toMatchObject({ type: "text", text: "Sim" });
  });
});

describe("media messages", () => {
  test("image", () => {
    const m = single(
      upsert({
        imageMessage: { caption: "foto", mimetype: "image/jpeg", fileLength: "20480" },
      }),
    );
    expect(m).toMatchObject({
      type: "image",
      text: "foto",
      mediaMime: "image/jpeg",
      mediaSize: 20480,
      hasMedia: true,
    });
  });

  test("video with seconds", () => {
    const m = single(
      upsert({ videoMessage: { mimetype: "video/mp4", seconds: 12, fileLength: 1000 } }),
    );
    expect(m).toMatchObject({ type: "video", mediaSeconds: 12, text: null });
  });

  test("gif is a video with gifPlayback", () => {
    const m = single(upsert({ videoMessage: { mimetype: "video/mp4", gifPlayback: true } }));
    expect(m.type).toBe("gif");
  });

  test("voice note vs audio file", () => {
    expect(
      single(
        upsert({ audioMessage: { mimetype: "audio/ogg; codecs=opus", ptt: true, seconds: 7 } }),
      ).type,
    ).toBe("voice");
    expect(single(upsert({ audioMessage: { mimetype: "audio/mpeg", ptt: false } })).type).toBe(
      "audio",
    );
  });

  test("document keeps name, mime and size", () => {
    const m = single(
      upsert({
        documentMessage: {
          fileName: "contrato.pdf",
          mimetype: "application/pdf",
          fileLength: { low: 5000, high: 0 },
        },
      }),
    );
    expect(m).toMatchObject({
      type: "document",
      mediaName: "contrato.pdf",
      mediaMime: "application/pdf",
      mediaSize: 5000,
    });
  });

  test("document with caption wrapper", () => {
    const m = single(
      upsert({
        documentWithCaptionMessage: {
          message: { documentMessage: { fileName: "a.xlsx", caption: "planilha" } },
        },
      }),
    );
    expect(m).toMatchObject({ type: "document", text: "planilha", mediaName: "a.xlsx" });
  });

  test("sticker", () => {
    const m = single(upsert({ stickerMessage: { mimetype: "image/webp" } }));
    expect(m).toMatchObject({ type: "sticker", mediaMime: "image/webp", hasMedia: true });
  });

  test("inline base64 from the webhook is kept", () => {
    const m = single(upsert({ imageMessage: { mimetype: "image/png" }, base64: "QUJD" }));
    expect(m.inlineBase64).toBe("QUJD");
  });
});

describe("other message types", () => {
  test("location", () => {
    const m = single(
      upsert({
        locationMessage: {
          degreesLatitude: -23.55,
          degreesLongitude: -46.63,
          name: "Escritorio",
          address: "Av Paulista",
        },
      }),
    );
    expect(m).toMatchObject({
      type: "location",
      latitude: -23.55,
      longitude: -46.63,
      text: "Escritorio - Av Paulista",
    });
  });

  test("contact card and contact list", () => {
    expect(
      single(upsert({ contactMessage: { displayName: "Joao", vcard: "BEGIN:VCARD" } })),
    ).toMatchObject({ type: "contact", text: "Joao" });
    expect(
      single(
        upsert({
          contactsArrayMessage: { contacts: [{ displayName: "Ana" }, { displayName: "Bia" }] },
        }),
      ),
    ).toMatchObject({ type: "contact", text: "Ana, Bia" });
  });

  test("reaction points at the target message", () => {
    const m = single(upsert({ reactionMessage: { key: { id: "TARGET" }, text: "👍" } }));
    expect(m).toMatchObject({
      type: "reaction",
      reactionEmoji: "👍",
      quotedWaMessageId: "TARGET",
    });
  });

  test("unknown types are kept as unsupported with any text found", () => {
    expect(single(upsert({ pollCreationMessage: { name: "Qual horario?" } }))).toMatchObject({
      type: "unsupported",
      text: "Qual horario?",
    });
    expect(single(upsert({ somethingNew: { foo: 1 } }))).toMatchObject({
      type: "unsupported",
      text: null,
    });
  });
});

describe("who sent it and where", () => {
  test("a message sent from the phone keeps fromMe and drops the pushName", () => {
    const m = single(upsert({ conversation: "mandei do celular" }, { fromMe: true }));
    expect(m).toMatchObject({ fromMe: true, pushName: null, remoteJid: JID });
  });

  test("group messages are flagged and have no phone", () => {
    const m = single(
      upsert(
        { conversation: "no grupo" },
        { remoteJid: "120363025246125486@g.us", participant: JID },
      ),
    );
    expect(m).toMatchObject({ isGroup: true, contactPhone: null, pushName: null });
  });

  test("lid jid falls back to the alternate phone jid", () => {
    const m = single(upsert({ conversation: "oi" }, { remoteJid: "999@lid", remoteJidAlt: JID }));
    expect(m).toMatchObject({ remoteJid: JID, contactPhone: "5511999998888" });
  });

  test("lid jid without an alternate stays as is with no phone", () => {
    const m = single(upsert({ conversation: "oi" }, { remoteJid: "999@lid" }));
    expect(m).toMatchObject({ remoteJid: "999@lid", contactPhone: null });
  });

  test("send.message events parse like upserts", () => {
    const body = { ...upsert({ conversation: "api" }, { fromMe: true }), event: "send.message" };
    expect(single(body)).toMatchObject({ fromMe: true, text: "api" });
  });

  test("upper snake event names and array payloads", () => {
    const body = {
      event: "MESSAGES_UPSERT",
      instance: "x",
      data: [
        { key: { remoteJid: JID, fromMe: false, id: "A" }, message: { conversation: "um" } },
        { key: { remoteJid: JID, fromMe: false, id: "B" }, message: { conversation: "dois" } },
      ],
    };
    const parsed = parseWebhook(body);
    expect(parsed.kind === "messages" && parsed.messages.map((m) => m.waMessageId)).toEqual([
      "A",
      "B",
    ]);
  });
});

describe("ignored payloads", () => {
  test("status broadcast", () => {
    expect(
      parseWebhook(upsert({ conversation: "story" }, { remoteJid: "status@broadcast" })),
    ).toEqual({ kind: "ignored", reason: "broadcast" });
  });

  test("protocol messages", () => {
    expect(
      parseWebhook(upsert({ protocolMessage: { type: "REVOKE" }, messageContextInfo: {} })),
    ).toEqual({ kind: "ignored", reason: "protocol" });
    expect(parseWebhook(upsert({ senderKeyDistributionMessage: {} }))).toEqual({
      kind: "ignored",
      reason: "protocol",
    });
  });

  test("garbage and unknown events", () => {
    expect(parseWebhook(null).kind).toBe("ignored");
    expect(parseWebhook({ event: "contacts.update", data: {} }).kind).toBe("ignored");
    expect(parseWebhook({ event: "messages.upsert", data: { key: {} } }).kind).toBe("ignored");
  });
});

describe("status updates", () => {
  test("maps evolution acks", () => {
    const parsed = parseWebhook({
      event: "messages.update",
      data: { keyId: "M1", remoteJid: JID, fromMe: true, status: "DELIVERY_ACK" },
    });
    expect(parsed).toEqual({
      kind: "statuses",
      updates: [{ waMessageId: "M1", remoteJid: JID, fromMe: true, status: "delivered" }],
    });
  });

  test("read, played and server ack", () => {
    const statuses = ["READ", "PLAYED", "SERVER_ACK", "ERROR"].map((status) => {
      const p = parseWebhook({ event: "MESSAGES_UPDATE", data: { messageId: "M", status } });
      return p.kind === "statuses" ? p.updates[0]?.status : null;
    });
    expect(statuses).toEqual(["read", "read", "sent", "failed"]);
  });

  test("unknown status is ignored", () => {
    expect(
      parseWebhook({ event: "messages.update", data: { keyId: "M", status: "WAT" } }).kind,
    ).toBe("ignored");
  });
});

describe("connection and qr", () => {
  test("connection open carries the wuid", () => {
    expect(
      parseWebhook({
        event: "connection.update",
        data: { instance: "x", state: "open", wuid: JID },
      }),
    ).toEqual({ kind: "connection", state: "open", wuid: JID });
  });

  test("connection close and unknown", () => {
    expect(parseWebhook({ event: "connection.update", data: { state: "close" } })).toEqual({
      kind: "connection",
      state: "close",
      wuid: null,
    });
    expect(parseWebhook({ event: "connection.update", data: { state: "weird" } }).kind).toBe(
      "ignored",
    );
  });

  test("qrcode updated", () => {
    expect(
      parseWebhook({
        event: "qrcode.updated",
        data: { qrcode: { base64: "data:image/png;base64,QQ" } },
      }),
    ).toEqual({ kind: "qr", base64: "data:image/png;base64,QQ" });
  });
});
