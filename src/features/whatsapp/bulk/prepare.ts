import { phoneKey } from "../phone";
import { findNameHeader, findPhoneHeader, type SheetData } from "./csv";
import { normalizeBrazilPhone, PHONE_REJECTION_LABELS } from "./phoneBr";
import { recipientVariables } from "./template";

export interface PreparedRecipient {
  line: number;
  phone: string;
  phoneKey: string;
  name: string;
  variables: Record<string, string>;
  optedOut: boolean;
}

export interface RejectedRow {
  line: number;
  raw: string;
  reason: string;
}

export interface PreparedSheet {
  headers: string[];
  recipients: PreparedRecipient[];
  invalid: RejectedRow[];
  duplicates: RejectedRow[];
  totalRows: number;
  missingPhoneColumn: boolean;
}

export const DUPLICATE_REASON = "Telefone repetido na planilha";

const FIRST_DATA_LINE = 2;

export function prepareSheet(sheet: SheetData, optedOutKeys: ReadonlySet<string>): PreparedSheet {
  const phoneHeader = findPhoneHeader(sheet.headers);
  const nameHeader = findNameHeader(sheet.headers);
  const result: PreparedSheet = {
    headers: sheet.headers,
    recipients: [],
    invalid: [],
    duplicates: [],
    totalRows: sheet.rows.length,
    missingPhoneColumn: phoneHeader === null,
  };
  if (phoneHeader === null) return result;
  const seen = new Set<string>();
  sheet.rows.forEach((row, index) => {
    const line = index + FIRST_DATA_LINE;
    const raw = row[phoneHeader] ?? "";
    const normalized = normalizeBrazilPhone(raw);
    if (!normalized.ok) {
      result.invalid.push({ line, raw, reason: PHONE_REJECTION_LABELS[normalized.reason] });
      return;
    }
    if (seen.has(normalized.phone)) {
      result.duplicates.push({ line, raw, reason: DUPLICATE_REASON });
      return;
    }
    seen.add(normalized.phone);
    const key = phoneKey(normalized.phone) ?? normalized.phone;
    const name = nameHeader === null ? "" : (row[nameHeader] ?? "");
    result.recipients.push({
      line,
      phone: normalized.phone,
      phoneKey: key,
      name,
      variables: recipientVariables(row, name),
      optedOut: optedOutKeys.has(key),
    });
  });
  return result;
}
