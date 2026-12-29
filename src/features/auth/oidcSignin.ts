import { randomBytes } from "node:crypto";
import { env } from "@/config/env";
import { generatePkce } from "./google";
import { LOGIN_RETURN_COOKIE } from "./loginReturn";
import { buildOidcAuthUrl, type OidcProviderConfig } from "./oidc";

const STATE_COOKIE = "wd_oauth_state";
const NONCE_COOKIE = "wd_oauth_nonce";
const PKCE_COOKIE = "wd_oauth_pkce_verifier";

export const OIDC_SIGNIN_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 10,
};

export interface OidcSignin {
  url: string;
  cookies: ReadonlyArray<readonly [name: string, value: string]>;
}

export function prepareOidcSignin(config: OidcProviderConfig, returnPath: string): OidcSignin {
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const { verifier, challenge } = generatePkce();
  return {
    url: buildOidcAuthUrl({
      config,
      clientId: env.OIDC_CLIENT_ID,
      redirectUri: `${env.BASE_URL}/auth/callback/oidc`,
      state,
      nonce,
      codeChallenge: challenge,
    }),
    cookies: [
      [STATE_COOKIE, state],
      [NONCE_COOKIE, nonce],
      [PKCE_COOKIE, verifier],
      [LOGIN_RETURN_COOKIE, returnPath],
    ],
  };
}
