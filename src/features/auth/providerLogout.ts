import type { OidcProviderConfig } from "./oidc";

const AUTHELIA_AUTHORIZATION_PATH = "/api/oidc/authorization";
const AUTHELIA_LOGOUT_PATH = "/logout";
const AUTHELIA_RETURN_PARAM = "rd";

export interface ProviderLogout {
  url: string;
  resumesSignin: boolean;
}

function autheliaLogout(config: OidcProviderConfig, signinUrl: string): ProviderLogout | null {
  if (!config.authorizationEndpoint.endsWith(AUTHELIA_AUTHORIZATION_PATH)) return null;
  const portal = config.authorizationEndpoint.slice(0, -AUTHELIA_AUTHORIZATION_PATH.length);
  const url = new URL(`${portal}${AUTHELIA_LOGOUT_PATH}`);
  url.searchParams.set(AUTHELIA_RETURN_PARAM, signinUrl);
  return { url: url.toString(), resumesSignin: true };
}

export function providerLogout(args: {
  config: OidcProviderConfig;
  clientId: string;
  postLogoutUrl: string;
  signinUrl: string;
}): ProviderLogout | null {
  const { config, clientId, postLogoutUrl, signinUrl } = args;
  if (config.endSessionEndpoint === null) return autheliaLogout(config, signinUrl);
  const url = new URL(config.endSessionEndpoint);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("post_logout_redirect_uri", postLogoutUrl);
  return { url: url.toString(), resumesSignin: false };
}
