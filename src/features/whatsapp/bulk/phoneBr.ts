import { WHATSAPP_BRAZIL_DDI } from "@/constants/whatsapp";
import { digitsOnly } from "../phone";

export type PhoneRejection = "empty" | "length" | "area_code" | "landline" | "mobile_prefix";

export type PhoneNormalization =
  | { ok: true; phone: string }
  | { ok: false; reason: PhoneRejection };

const LEADING_ZEROS = /^0+/;
const NATIONAL_LENGTHS = [10, 11];
const FULL_LENGTHS = [12, 13];
const AREA_CODE_LENGTH = 2;
const MOBILE_LOCAL_LENGTH = 9;
const LANDLINE_LOCAL_LENGTH = 8;
const MOBILE_PREFIX = "9";
const MIN_AREA_CODE = 11;
const LANDLINE_LEADING_DIGITS = ["2", "3", "4", "5"];

export const PHONE_REJECTION_LABELS: Record<PhoneRejection, string> = {
  empty: "Telefone vazio",
  length: "Quantidade de dígitos inválida",
  area_code: "DDD inválido",
  landline: "Telefone fixo (não recebe WhatsApp)",
  mobile_prefix: "Celular deve começar com 9",
};

function nationalPart(digits: string): string | null {
  if (digits.startsWith(WHATSAPP_BRAZIL_DDI) && FULL_LENGTHS.includes(digits.length))
    return digits.slice(WHATSAPP_BRAZIL_DDI.length);
  if (NATIONAL_LENGTHS.includes(digits.length)) return digits;
  return null;
}

function validAreaCode(areaCode: string): boolean {
  const value = Number(areaCode);
  return value >= MIN_AREA_CODE && !areaCode.endsWith("0");
}

function localNumber(
  local: string,
): { ok: true; local: string } | { ok: false; reason: PhoneRejection } {
  if (local.length === MOBILE_LOCAL_LENGTH)
    return local.startsWith(MOBILE_PREFIX)
      ? { ok: true, local }
      : { ok: false, reason: "mobile_prefix" };
  if (local.length === LANDLINE_LOCAL_LENGTH) {
    const first = local.slice(0, 1);
    if (LANDLINE_LEADING_DIGITS.includes(first)) return { ok: false, reason: "landline" };
    return { ok: true, local: `${MOBILE_PREFIX}${local}` };
  }
  return { ok: false, reason: "length" };
}

export function normalizeBrazilPhone(raw: string): PhoneNormalization {
  const digits = digitsOnly(raw).replace(LEADING_ZEROS, "");
  if (digits === "") return { ok: false, reason: "empty" };
  const national = nationalPart(digits);
  if (national === null) return { ok: false, reason: "length" };
  const areaCode = national.slice(0, AREA_CODE_LENGTH);
  if (!validAreaCode(areaCode)) return { ok: false, reason: "area_code" };
  const local = localNumber(national.slice(AREA_CODE_LENGTH));
  if (!local.ok) return local;
  return { ok: true, phone: `${WHATSAPP_BRAZIL_DDI}${areaCode}${local.local}` };
}
