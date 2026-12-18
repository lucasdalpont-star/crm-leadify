import {
  WHATSAPP_BRAZIL_DDI,
  WHATSAPP_GROUP_JID_SUFFIX,
  WHATSAPP_LID_JID_SUFFIX,
  WHATSAPP_PHONE_MAX_DIGITS,
  WHATSAPP_PHONE_MIN_DIGITS,
  WHATSAPP_USER_JID_SUFFIX,
} from "@/constants/whatsapp";

const NON_DIGITS = /\D/g;
const LEADING_ZEROS = /^0+/;
const DEVICE_SUFFIX = /:\d+$/;
const MATCH_TAIL_LENGTH = 8;
const BR_DDD_LENGTH = 2;
const BR_MOBILE_LENGTH = 9;
const BR_NATIONAL_LENGTHS = [10, 11];
const BR_FULL_LENGTHS = [12, 13];

export function digitsOnly(raw: string): string {
  return raw.replace(NON_DIGITS, "");
}

export function isGroupJid(jid: string): boolean {
  return jid.endsWith(WHATSAPP_GROUP_JID_SUFFIX);
}

export function phoneFromJid(jid: string): string | null {
  if (!jid.endsWith(WHATSAPP_USER_JID_SUFFIX)) return null;
  const user = jid.slice(0, -WHATSAPP_USER_JID_SUFFIX.length).replace(DEVICE_SUFFIX, "");
  const digits = digitsOnly(user);
  if (digits.length < WHATSAPP_PHONE_MIN_DIGITS || digits.length > WHATSAPP_PHONE_MAX_DIGITS)
    return null;
  return digits;
}

export function isLidJid(jid: string): boolean {
  return jid.endsWith(WHATSAPP_LID_JID_SUFFIX);
}

export function jidFromPhone(phone: string): string {
  return `${digitsOnly(phone)}${WHATSAPP_USER_JID_SUFFIX}`;
}

function brazilKey(national: string): string {
  const ddd = national.slice(0, BR_DDD_LENGTH);
  let local = national.slice(BR_DDD_LENGTH);
  if (local.length === BR_MOBILE_LENGTH && local.startsWith("9")) local = local.slice(1);
  return `${WHATSAPP_BRAZIL_DDI}${ddd}${local}`;
}

export function phoneKey(raw: string): string | null {
  const digits = digitsOnly(raw).replace(LEADING_ZEROS, "");
  if (digits.length < WHATSAPP_PHONE_MIN_DIGITS) return null;
  if (digits.startsWith(WHATSAPP_BRAZIL_DDI) && BR_FULL_LENGTHS.includes(digits.length))
    return brazilKey(digits.slice(WHATSAPP_BRAZIL_DDI.length));
  if (BR_NATIONAL_LENGTHS.includes(digits.length)) return brazilKey(digits);
  return digits;
}

export function phoneMatchTail(raw: string): string | null {
  const digits = digitsOnly(raw);
  if (digits.length < MATCH_TAIL_LENGTH) return null;
  return digits.slice(-MATCH_TAIL_LENGTH);
}

export function samePhone(a: string, b: string): boolean {
  const left = phoneKey(a);
  return left !== null && left === phoneKey(b);
}

export function formatPhoneE164(digits: string): string {
  return `+${digitsOnly(digits)}`;
}
