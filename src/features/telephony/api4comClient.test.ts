import { afterEach, describe, expect, it, vi } from "vitest";
import { ERROR_IDS } from "@/constants/errorIds";
import { fetchExtension, fetchProfile, placeCall, saveWebhook } from "./api4comClient";

const TOKEN = "tok-secreto-123456";
const signal = (): AbortSignal => new AbortController().signal;

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

function sentBody(mock: ReturnType<typeof answer>, call: number): Record<string, unknown> {
  return JSON.parse(mock.mock.calls[call]?.[1]?.body as string);
}

function byMethod(onGet: string, onWrite: string) {
  return vi.fn<typeof fetch>((_url, init) =>
    Promise.resolve(new Response(init?.method === "GET" ? onGet : onWrite, { status: 200 })),
  );
}

describe("api4com client", () => {
  it("sends the raw token in Authorization, without Bearer", async () => {
    const f = answer(200, { uuid: "u1", name: "Karla", email: "k@x.com" });
    const r = await fetchProfile(TOKEN, signal());
    expect(r).toEqual({ ok: true, value: { uuid: "u1", name: "Karla", email: "k@x.com" } });
    expect(f.mock.calls[0]?.[0]).toBe("https://api.api4com.com/api/v1/users/me");
    expect((f.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization).toBe(TOKEN);
  });

  it("reads the extension and drops the SIP password", async () => {
    answer(200, [
      { id: 1, gateway: "sippulse", metadata: { username: "1012", password: "segredo-sip" } },
    ]);
    const r = await fetchExtension(TOKEN, signal());
    expect(r).toEqual({ ok: true, value: "1012" });
    expect(JSON.stringify(r)).not.toContain("segredo-sip");
  });

  it("says the extension is missing when the list is empty", async () => {
    answer(200, []);
    const r = await fetchExtension(TOKEN, signal());
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.TEL_NO_EXTENSION);
  });

  it("posts the call to /calls with the gateway and the call reference", async () => {
    const f = answer(200, { status: "200", id: "ext-1", message: "ok" });
    const r = await placeCall(
      TOKEN,
      { extension: "1012", called: "+5511987654321", callRef: "ref-1" },
      signal(),
    );
    expect(r).toEqual({ ok: true, value: "ext-1" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(sentBody(f, 0)).toEqual({
      extension: "1012",
      caller: "1012",
      called: "+5511987654321",
      metadata: { gateway: "leadify-crm", callRef: "ref-1" },
    });
  });

  it.each([
    [401, ERROR_IDS.TEL_TOKEN_INVALID],
    [402, ERROR_IDS.TEL_PLAN],
    [403, ERROR_IDS.TEL_PLAN],
    [404, ERROR_IDS.TEL_EXTENSION_NOT_FOUND],
    [422, ERROR_IDS.TEL_NUMBER_INVALID],
    [424, ERROR_IDS.TEL_WEBPHONE_OFFLINE],
    [429, ERROR_IDS.TEL_RATE_LIMITED],
    [503, ERROR_IDS.TEL_UNAVAILABLE],
    [500, ERROR_IDS.TEL_UNAVAILABLE],
  ])("maps HTTP %s without retrying and without leaking the token", async (status, id) => {
    const f = answer(status, { error: { message: TOKEN } });
    const r = await placeCall(TOKEN, { extension: "1", called: "+55", callRef: "r" }, signal());
    expect(!r.ok && r.error.id).toBe(id);
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r)).not.toContain(TOKEN);
  });

  it("reports a timeout as unconfirmed and does not repeat the request", async () => {
    const f = vi.fn<typeof fetch>(() =>
      Promise.reject(new DOMException("timed out", "TimeoutError")),
    );
    vi.stubGlobal("fetch", f);
    const r = await placeCall(TOKEN, { extension: "1", called: "+55", callRef: "r" }, signal());
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.TEL_NO_RESPONSE);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("sends the integration id only when one already exists", async () => {
    const first = byMethod("[]", JSON.stringify({ id: 9, gateway: "leadify-crm" }));
    vi.stubGlobal("fetch", first);
    expect(await saveWebhook(TOKEN, "https://crm/x", signal())).toEqual({ ok: true, value: 9 });
    const created = sentBody(first, 1);
    expect(created.id).toBeUndefined();
    expect(created.metadata).toEqual({
      webhookUrl: "https://crm/x",
      webhookVersion: "v1.8",
      webhookTypes: ["channel-answer", "channel-hangup"],
    });

    const found = JSON.stringify({ id: 7, gateway: "leadify-crm" });
    const second = byMethod(`[${found}]`, found);
    vi.stubGlobal("fetch", second);
    expect(await saveWebhook(TOKEN, "https://crm/x", signal())).toEqual({ ok: true, value: 7 });
    expect(sentBody(second, 1).id).toBe(7);
  });
});
