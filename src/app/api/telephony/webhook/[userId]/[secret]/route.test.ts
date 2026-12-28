import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const findAccount = vi.fn();
const recordHangup = vi.fn();
vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/features/telephony/accounts", () => ({ findAccount }));
vi.mock("@/features/telephony/webhook", () => ({ recordHangup }));

const { POST } = await import("./route");

const USER = "3f0c1f0e-6f3a-4a9e-9a55-0d6f4e1b2c3d";
const SECRET = "s".repeat(43);

function post(userId: string, secret: string, body: string): Promise<Response> {
  const req = new Request("https://crm.test/x", { method: "POST", body }) as NextRequest;
  return POST(req, { params: Promise.resolve({ userId, secret }) });
}

beforeEach(() => {
  findAccount.mockReset().mockResolvedValue({ webhookSecret: SECRET });
  recordHangup.mockReset().mockResolvedValue(undefined);
});

describe("api4com webhook route", () => {
  it("processes a payload that carries the right secret", async () => {
    const res = await post(USER, SECRET, '{"a":1}');
    expect(res.status).toBe(200);
    expect(recordHangup).toHaveBeenCalledWith({}, USER, { a: 1 }, expect.any(AbortSignal));
  });

  it.each([
    ["wrong secret", USER, "x".repeat(43)],
    ["bad user id", "abc", SECRET],
  ])("answers 404 for a %s", async (_name, userId, secret) => {
    expect((await post(userId, secret, "{}")).status).toBe(404);
    expect(recordHangup).not.toHaveBeenCalled();
  });

  it("answers 404 when the user has no account", async () => {
    findAccount.mockResolvedValue(null);
    expect((await post(USER, SECRET, "{}")).status).toBe(404);
  });

  it("answers 400 for a body that is not JSON", async () => {
    expect((await post(USER, SECRET, "nope")).status).toBe(400);
  });

  it("answers 500 so api4com delivers again, without logging the payload", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    recordHangup.mockRejectedValue(new Error("number +5511987654321"));
    expect((await post(USER, SECRET, "{}")).status).toBe(500);
    expect(JSON.stringify(log.mock.calls)).not.toContain("+55");
    log.mockRestore();
  });
});
