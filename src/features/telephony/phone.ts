const BRAZIL_DDI = "55";
const NATIONAL_LENGTHS = [10, 11];
const FULL_LENGTHS = [12, 13];
const E164_MIN_DIGITS = 8;
const E164_MAX_DIGITS = 15;
const AREA_CODE_LENGTH = 2;
const PHONE_CHARACTERS = /^[\d\s()+.-]+$/;

function brazilNumber(national: string): string | null {
  return /^[1-9]{2}/.test(national.slice(0, AREA_CODE_LENGTH)) ? `+${BRAZIL_DDI}${national}` : null;
}

export function toDialNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!PHONE_CHARACTERS.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    const fits = digits.length >= E164_MIN_DIGITS && digits.length <= E164_MAX_DIGITS;
    return fits ? `+${digits}` : null;
  }
  if (digits.startsWith(BRAZIL_DDI) && FULL_LENGTHS.includes(digits.length))
    return brazilNumber(digits.slice(BRAZIL_DDI.length));
  const national = digits.replace(/^0+/, "");
  return NATIONAL_LENGTHS.includes(national.length) ? brazilNumber(national) : null;
}
