import { emailPointSchema } from "@/features/contacts/schemas";
import { stripAccents } from "./csvSynonyms";

const LOWER_WORDS: ReadonlySet<string> = new Set(["de", "da", "do", "das", "dos", "e"]);
const UPPER_WORDS: ReadonlySet<string> = new Set(["ltda", "ltda.", "me", "epp", "s/a", "sa"]);
const WORD_START = /(^|[-/(.]|\bd')(\p{L})/gu;
const PLACEHOLDER_EMAIL = /^x+@x+(\.x+)+$/;
const REPEATED_DIGIT = /^(\d)\1+$/;
const NO_NUMBER = /^(sn|s\/n|s\.n\.?|0+)$/i;
const MOBILE_DIGITS = 11;
const LANDLINE_DIGITS = 10;
const CNPJ_DIGITS = 14;
const CEP_DIGITS = 8;
const AREA_DIGITS = 2;

function titleWord(word: string, index: number): string {
  if (UPPER_WORDS.has(word)) return word.toUpperCase();
  if (index > 0 && LOWER_WORDS.has(word)) return word;
  return word.replace(WORD_START, (_, lead: string, letter: string) => lead + letter.toUpperCase());
}

export function titleCase(value: string): string {
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean !== clean.toUpperCase()) return clean;
  return clean.toLowerCase().split(" ").map(titleWord).join(" ");
}

export function formatCnpj(value: string): string {
  const digits = value.replace(/[.\-/\s]/g, "");
  if (!/^\d{1,14}$/.test(digits)) return value.trim();
  return digits
    .padStart(CNPJ_DIGITS, "0")
    .replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

export function formatCep(value: string): string {
  const digits = value.replace(/[.\-\s]/g, "");
  if (!/^\d{7,8}$/.test(digits)) return value.trim();
  return digits.padStart(CEP_DIGITS, "0").replace(/^(\d{5})(\d{3})$/, "$1-$2");
}

export function formatHouseNumber(value: string): string {
  const clean = value.trim();
  return NO_NUMBER.test(clean) ? "S/N" : clean;
}

export interface Phones {
  mobile: string[];
  landline: string[];
  invalid: string[];
}

function addPhone(phones: Phones, raw: string): void {
  const digits = raw.replace(/\D/g, "");
  const local = digits.slice(AREA_DIGITS);
  if (REPEATED_DIGIT.test(local)) return;
  if (digits.length !== MOBILE_DIGITS && digits.length !== LANDLINE_DIGITS) {
    phones.invalid.push(raw);
    return;
  }
  const formatted = `(${digits.slice(0, AREA_DIGITS)}) ${local.slice(0, -4)}-${local.slice(-4)}`;
  (digits.length === MOBILE_DIGITS ? phones.mobile : phones.landline).push(formatted);
}

function parts(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

export function readPhones(value: string): Phones {
  const phones: Phones = { mobile: [], landline: [], invalid: [] };
  for (const part of parts(value)) addPhone(phones, part);
  return phones;
}

export function readEmails(value: string): { valid: string[]; invalid: string[] } {
  const real = parts(value.toLowerCase()).filter((email) => !PLACEHOLDER_EMAIL.test(email));
  const accepted = (email: string): boolean =>
    emailPointSchema.shape.value.safeParse(email).success;
  return { valid: real.filter(accepted), invalid: real.filter((email) => !accepted(email)) };
}

export interface Partner {
  name: string;
  role: string;
}

function readPartner(entry: string): Partner {
  const [role, ...rest] = entry.split(" - ");
  if (rest.length === 0) return { name: titleCase(entry), role: "" };
  return { name: titleCase(rest.join(" - ")), role: (role ?? "").trim() };
}

export function readPartners(value: string): Partner[] {
  return value
    .split(/,(?=[^,]* - )/)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map(readPartner);
}

export function partnerText({ name, role }: Partner): string {
  return role === "" ? name : `${name} (${role})`;
}

function partnerKey(entry: string): string {
  return stripAccents(
    entry
      .replace(/\s*\([^()]*\)$/, "")
      .trim()
      .toLowerCase(),
  );
}

export function mergeNameList(current: unknown, incoming: string): string {
  const existing = typeof current === "string" && current !== "" ? current.split(", ") : [];
  const known = new Set(existing.map(partnerKey));
  for (const entry of incoming.split(", ")) {
    if (known.has(partnerKey(entry))) continue;
    known.add(partnerKey(entry));
    existing.push(entry);
  }
  return existing.join(", ");
}
