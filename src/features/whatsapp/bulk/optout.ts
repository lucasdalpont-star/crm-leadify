import { WHATSAPP_BULK_OPTOUT_WORDS } from "@/constants/whatsappBulk";

const ACCENTS = /[̀-ͯ]/g;
const PUNCTUATION = /[^\p{L}\p{N}\s]/gu;

export function isOptOutText(text: string | null): boolean {
  if (text === null) return false;
  const cleaned = text
    .normalize("NFD")
    .replace(ACCENTS, "")
    .replace(PUNCTUATION, "")
    .trim()
    .toLowerCase();
  return WHATSAPP_BULK_OPTOUT_WORDS.some((word) => word === cleaned);
}
