import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { db } from "@/db/client";
import { CSRF_COOKIE } from "@/features/auth/csrf";
import { logoutCore } from "@/features/auth/logout";
import { fetchOidcConfig } from "@/features/auth/oidc";
import { OIDC_SIGNIN_COOKIE_OPTIONS, prepareOidcSignin } from "@/features/auth/oidcSignin";
import { providerLogout } from "@/features/auth/providerLogout";
import { SESSION_COOKIE } from "@/features/auth/session";
import { LOGIN_PATH } from "@/features/auth/signinEntry";

const CLEARED_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 0,
} as const;

const SEE_OTHER = 303;

interface SignOutTarget {
  url: string;
  cookies: ReadonlyArray<readonly [name: string, value: string]>;
}

async function providerTarget(signal: AbortSignal): Promise<SignOutTarget | null> {
  if (!env.oidcEnabled) return null;
  const config = await fetchOidcConfig(env.OIDC_ISSUER_URL ?? "", signal, { fetchImpl: fetch });
  if (!config.ok) return null;
  const signin = prepareOidcSignin(config.value, "/");
  const logout = providerLogout({
    config: config.value,
    clientId: env.OIDC_CLIENT_ID,
    postLogoutUrl: new URL(LOGIN_PATH, env.BASE_URL).toString(),
    signinUrl: signin.url,
  });
  if (logout === null) return null;
  return { url: logout.url, cookies: logout.resumesSignin ? signin.cookies : [] };
}

function signedOut(target: SignOutTarget | null): NextResponse {
  const res = NextResponse.redirect(target?.url ?? new URL(LOGIN_PATH, env.BASE_URL), SEE_OTHER);
  res.cookies.set(SESSION_COOKIE, "", CLEARED_COOKIE_OPTIONS);
  res.cookies.set(CSRF_COOKIE, "", { ...CLEARED_COOKIE_OPTIONS, httpOnly: false });
  for (const [name, value] of target?.cookies ?? []) {
    res.cookies.set(name, value, OIDC_SIGNIN_COOKIE_OPTIONS);
  }
  return res;
}

export async function GET(): Promise<NextResponse> {
  const signal = AbortSignal.timeout(10_000);

  try {
    const jar = await cookies();
    const sid = jar.get(SESSION_COOKIE)?.value ?? null;

    await logoutCore({ db, sid, signal });
  } catch (e) {
    console.error("[auth/logout] infra error during logout:", e);
  }

  try {
    return signedOut(await providerTarget(signal));
  } catch (e) {
    console.error("[auth/logout] could not reach the sign-in provider:", e);
    return signedOut(null);
  }
}

export { GET as POST };
