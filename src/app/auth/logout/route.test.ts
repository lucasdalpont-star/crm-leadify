import { beforeEach, describe, expect, test, vi } from "vitest";

const env = vi.hoisted(() => ({
  BASE_URL: "https://crm.example.test",
  OIDC_ISSUER_URL: "https://auth.example.test",
  OIDC_CLIENT_ID: "crm",
  oidcEnabled: true,
  NODE_ENV: "production",
}));
const logoutCore = vi.hoisted(() => vi.fn());

vi.mock("@/config/env", () => ({ env }));
vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/features/auth/logout", () => ({ logoutCore }));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => ({ value: "sid" }) }),
}));

import { clearOidcConfigCache } from "@/features/auth/oidc";
import { GET } from "./route";

function discovery(): Response {
  const issuer = env.OIDC_ISSUER_URL;
  return new Response(
    JSON.stringify({
      issuer,
      authorization_endpoint: `${issuer}/api/oidc/authorization`,
      token_endpoint: `${issuer}/api/oidc/token`,
      jwks_uri: `${issuer}/jwks.json`,
    }),
  );
}

beforeEach(() => {
  clearOidcConfigCache();
  env.oidcEnabled = true;
  logoutCore.mockReset();
  logoutCore.mockResolvedValue({ ok: true, value: { userId: "u" } });
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(discovery())),
  );
});

describe("GET /auth/logout", () => {
  test("ends the app session and then the provider session, returning to the sign-in", async () => {
    const res = await GET();

    const location = new URL(res.headers.get("location") ?? "");
    expect(logoutCore).toHaveBeenCalledOnce();
    expect(res.status).toBe(303);
    expect(location.origin + location.pathname).toBe("https://auth.example.test/logout");
    const signin = new URL(location.searchParams.get("rd") ?? "");
    expect(signin.origin + signin.pathname).toBe(
      "https://auth.example.test/api/oidc/authorization",
    );
    expect(signin.searchParams.get("redirect_uri")).toBe(
      "https://crm.example.test/auth/callback/oidc",
    );
    expect(res.cookies.get("wd_sid")?.maxAge).toBe(0);
    expect(res.cookies.get("wd_oauth_state")?.value).toBe(signin.searchParams.get("state"));
    expect(res.cookies.get("wd_oauth_nonce")?.value).toBe(signin.searchParams.get("nonce"));
    expect(res.cookies.get("wd_oauth_pkce_verifier")?.value).toBeTruthy();
    expect(res.cookies.get("wd_login_return")?.value).toBe("/");
  });

  test("still ends the provider session when the database fails", async () => {
    logoutCore.mockRejectedValue(new TypeError("db down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const res = await GET();

    expect(res.headers.get("location")).toContain("https://auth.example.test/logout");
  });

  test("falls back to the app login when the provider cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("offline"))),
    );

    const res = await GET();

    expect(res.headers.get("location")).toBe("https://crm.example.test/login");
  });

  test("still clears the app session when the provider answers with garbage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("<html>"))),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const res = await GET();

    expect(res.headers.get("location")).toBe("https://crm.example.test/login");
    expect(res.cookies.get("wd_sid")?.maxAge).toBe(0);
  });

  test("goes to the app login when no OIDC provider is configured", async () => {
    env.oidcEnabled = false;

    const res = await GET();

    expect(res.headers.get("location")).toBe("https://crm.example.test/login");
  });
});
