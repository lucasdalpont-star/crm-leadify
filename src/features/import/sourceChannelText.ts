import { SOURCE_CHANNELS, type SourceChannelKey } from "@/constants/sourceChannels";
import { stripAccents } from "./csvSynonyms";

const ALIASES: Record<string, SourceChannelKey> = {
  prospeccao: "outbound",
  "prospeccao ativa": "outbound",
  "lista fria": "outbound",
  lista: "outbound",
  frio: "outbound",
  indicacao: "referral",
  formulario: "web_form",
  campanha: "campaign",
  social: "social",
  "redes sociais": "social",
  instagram: "social",
  evento: "event",
  anuncio: "advertising",
  anuncios: "advertising",
  "trafego pago": "advertising",
  outro: "other",
  outros: "other",
};

function canonical(value: string): string {
  return stripAccents(value.trim().toLowerCase()).replace(/\s+/g, " ");
}

const BY_TEXT: Map<string, SourceChannelKey> = new Map([
  ...(Object.entries(SOURCE_CHANNELS) as [SourceChannelKey, { name: string }][]).flatMap(
    ([key, { name }]) => [
      [canonical(key), key] as const,
      [canonical(key.replace(/_/g, " ")), key] as const,
      [canonical(name), key] as const,
    ],
  ),
  ...Object.entries(ALIASES),
]);

export function normalizeSourceChannel(value: unknown): unknown {
  if (typeof value !== "string") return value;
  return BY_TEXT.get(canonical(value)) ?? value;
}
