import { describe, expect, test } from "vitest";
import type { OidcProviderConfig } from "./oidc";
import { providerLogout } from "./providerLogout";

const AUTHELIA = "https://auth.example.test";
const KEYCLOAK = "https://id.example.test/realms/crm";
const LOGIN_URL = "https://crm.example.test/login";

function config(overrides: Partial<OidcProviderConfig> & { issuer: string }): OidcProviderConfig {
  return {
    authorizationEndpoint: `${overrides.issuer}/authorize`,
    tokenEndpoint: `${overrides.issuer}/token`,
    jwksUri: `${overrides.issuer}/jwks.json`,
    endSessionEndpoint: null,
    ...overrides,
  };
}

function authelia(issuer: string): OidcProviderConfig {
  return config({ issuer, authorizationEndpoint: `${issuer}/api/oidc/authorization` });
}

function logout(provider: OidcProviderConfig) {
  return providerLogout({
    config: provider,
    clientId: "crm",
    postLogoutUrl: LOGIN_URL,
    signinUrl: `${provider.authorizationEndpoint}?client_id=crm&state=s`,
  });
}

describe("providerLogout", () => {
  test("sends Authelia to its own authorization page, so any cookie domain accepts it", () => {
    const result = logout(authelia(AUTHELIA));

    const url = new URL(result?.url ?? "");
    expect(url.origin + url.pathname).toBe(`${AUTHELIA}/logout`);
    expect(url.searchParams.get("rd")).toBe(
      `${AUTHELIA}/api/oidc/authorization?client_id=crm&state=s`,
    );
    expect(result?.resumesSignin).toBe(true);
  });

  test("keeps the sub-path of an Authelia served under a prefix", () => {
    const result = logout(authelia(`${AUTHELIA}/authelia`));

    expect(new URL(result?.url ?? "").pathname).toBe("/authelia/logout");
  });

  test("uses the end session endpoint when the provider publishes one", () => {
    const result = logout(config({ issuer: KEYCLOAK, endSessionEndpoint: `${KEYCLOAK}/logout` }));

    const url = new URL(result?.url ?? "");
    expect(url.origin + url.pathname).toBe(`${KEYCLOAK}/logout`);
    expect(url.searchParams.get("client_id")).toBe("crm");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe(LOGIN_URL);
    expect(result?.resumesSignin).toBe(false);
  });

  test("returns null when the provider offers no known way to end its session", () => {
    expect(logout(config({ issuer: KEYCLOAK }))).toBeNull();
  });
});
