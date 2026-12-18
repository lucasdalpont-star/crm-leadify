import { type Env, env } from "@/config/env";
import { makeEvolutionClient } from "./evolutionClient";

type SettingsSource = Pick<
  Env,
  | "EVOLUTION_API_URL"
  | "EVOLUTION_API_KEY"
  | "WHATSAPP_INSTANCE_PREFIX"
  | "WHATSAPP_WEBHOOK_BASE_URL"
  | "BASE_URL"
>;

export interface WhatsAppSettings {
  apiUrl: string;
  apiKey: string;
  instancePrefix: string;
  webhookBaseUrl: string;
}

export function whatsAppSettings(source: SettingsSource = env): WhatsAppSettings | null {
  const apiUrl = source.EVOLUTION_API_URL;
  const apiKey = source.EVOLUTION_API_KEY.trim();
  if (apiUrl === undefined || apiKey === "") return null;
  return {
    apiUrl,
    apiKey,
    instancePrefix: source.WHATSAPP_INSTANCE_PREFIX,
    webhookBaseUrl: source.WHATSAPP_WEBHOOK_BASE_URL ?? source.BASE_URL.replace(/\/+$/, ""),
  };
}

export function isWhatsAppEnabled(source: SettingsSource = env): boolean {
  return whatsAppSettings(source) !== null;
}

export function evolutionClientFromEnv(source: SettingsSource = env) {
  const settings = whatsAppSettings(source);
  if (settings === null) return null;
  return makeEvolutionClient({
    baseUrl: settings.apiUrl,
    apiKey: settings.apiKey,
    instancePrefix: settings.instancePrefix,
  });
}

export function webhookUrlFor(
  accountId: string,
  secret: string,
  source: SettingsSource = env,
): string | null {
  const settings = whatsAppSettings(source);
  if (settings === null) return null;
  return `${settings.webhookBaseUrl}/api/whatsapp/webhook/${accountId}/${secret}`;
}
