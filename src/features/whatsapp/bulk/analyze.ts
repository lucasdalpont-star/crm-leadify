import type { AppError } from "@/constants/errorIds";
import {
  WHATSAPP_BULK_MAX_CSV_CHARS,
  WHATSAPP_BULK_MAX_ROWS,
  WHATSAPP_BULK_PREVIEW_ISSUES,
  WHATSAPP_BULK_PREVIEW_ROWS,
} from "@/constants/whatsappBulk";
import type { Db } from "@/db/client";
import { err, ok, type Result } from "@/types/result";
import { parseSheetCsv } from "./csv";
import { type PreparedSheet, prepareSheet } from "./prepare";
import { bulkInvalid, loadOptedOutKeys } from "./store";
import { renderTemplate, unknownVariables } from "./template";

export interface UploadPreview {
  headers: string[];
  totalRows: number;
  validCount: number;
  optedOutCount: number;
  invalid: { line: number; raw: string; reason: string }[];
  duplicates: { line: number; raw: string; reason: string }[];
  invalidCount: number;
  duplicateCount: number;
  sample: { phone: string; name: string; message: string }[];
}

export async function analyzeUpload(
  db: Db,
  input: { csv: string; template: string },
  signal: AbortSignal,
): Promise<Result<{ sheet: PreparedSheet; preview: UploadPreview }, AppError>> {
  if (input.csv.length > WHATSAPP_BULK_MAX_CSV_CHARS)
    return err(bulkInvalid("A planilha é grande demais."));
  const parsed = parseSheetCsv(input.csv);
  if (parsed.rows.length > WHATSAPP_BULK_MAX_ROWS)
    return err(bulkInvalid(`A planilha tem mais de ${WHATSAPP_BULK_MAX_ROWS} linhas.`));
  const base = prepareSheet(parsed, new Set());
  if (base.missingPhoneColumn)
    return err(bulkInvalid("A planilha precisa ter uma coluna chamada telefone."));
  const unknown = unknownVariables(input.template, parsed.headers);
  if (unknown.length > 0)
    return err(
      bulkInvalid(
        `Variáveis que não existem na planilha: ${unknown.map((k) => `{{${k}}}`).join(", ")}`,
      ),
    );
  const blocked = await loadOptedOutKeys(
    db,
    base.recipients.map((r) => r.phoneKey),
    signal,
  );
  const recipients = base.recipients.map((r) => ({ ...r, optedOut: blocked.has(r.phoneKey) }));
  const sheet = { ...base, recipients };
  const sendable = recipients.filter((r) => !r.optedOut);
  return ok({
    sheet,
    preview: {
      headers: sheet.headers,
      totalRows: sheet.totalRows,
      validCount: sendable.length,
      optedOutCount: recipients.length - sendable.length,
      invalid: sheet.invalid.slice(0, WHATSAPP_BULK_PREVIEW_ISSUES),
      duplicates: sheet.duplicates.slice(0, WHATSAPP_BULK_PREVIEW_ISSUES),
      invalidCount: sheet.invalid.length,
      duplicateCount: sheet.duplicates.length,
      sample: sendable.slice(0, WHATSAPP_BULK_PREVIEW_ROWS).map((r) => ({
        phone: r.phone,
        name: r.name,
        message: renderTemplate(input.template, r.variables),
      })),
    },
  });
}
