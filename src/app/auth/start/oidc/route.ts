import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import { safeLoginReturnPath } from "@/features/auth/loginReturn";
import { fetchOidcConfig } from "@/features/auth/oidc";
import { OIDC_SIGNIN_COOKIE_OPTIONS, prepareOidcSignin } from "@/features/auth/oidcSignin";
import { checkRateLimit, tooManyRequestsResponse } from "@/server/rateLimitGuard";

export async function GET(req: NextRequest): Promise<Response> {
  const limit = checkRateLimit("authStart", req.headers);
  if (!limit.allowed) return tooManyRequestsResponse(limit);

  const signal = AbortSignal.timeout(10_000);
  if (!env.oidcEnabled) {
    return NextResponse.redirect(new URL("/login?error=auth_failed", env.BASE_URL));
  }
  const issuer = env.OIDC_ISSUER_URL ?? "";
  const config = await fetchOidcConfig(issuer, signal, { fetchImpl: fetch });
  if (!config.ok) {
    return NextResponse.redirect(new URL("/login?error=auth_failed", env.BASE_URL));
  }

  const signin = prepareOidcSignin(
    config.value,
    safeLoginReturnPath(req.nextUrl.searchParams.get("next")),
  );
  const jar = await cookies();
  for (const [name, value] of signin.cookies) jar.set(name, value, OIDC_SIGNIN_COOKIE_OPTIONS);
  return NextResponse.redirect(signin.url);
}
