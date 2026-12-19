import { WHATSAPP_BULK_NAME_HEADERS, WHATSAPP_BULK_PHONE_HEADERS } from "@/constants/whatsappBulk";
import { variableKey } from "./template";

export interface SheetData {
  headers: string[];
  rows: Record<string, string>[];
}

const BOM = "﻿";
const DELIMITERS = [";", ",", "\t"] as const;

function firstLine(text: string): string {
  const end = text.search(/\r|\n/);
  return end === -1 ? text : text.slice(0, end);
}

export function detectDelimiter(text: string): string {
  const line = firstLine(text);
  let best: string = ",";
  let bestCount = 0;
  for (const delimiter of DELIMITERS) {
    const count = line.split(delimiter).length - 1;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

interface Cursor {
  records: string[][];
  record: string[];
  field: string;
  quoted: boolean;
}

function closeField(cursor: Cursor): void {
  cursor.record.push(cursor.field);
  cursor.field = "";
}

function closeRecord(cursor: Cursor): void {
  closeField(cursor);
  cursor.records.push(cursor.record);
  cursor.record = [];
}

function stepQuoted(cursor: Cursor, text: string, index: number): number {
  const char = text[index] ?? "";
  if (char !== '"') {
    cursor.field += char;
    return 1;
  }
  if (text[index + 1] === '"') {
    cursor.field += '"';
    return 2;
  }
  cursor.quoted = false;
  return 1;
}

function stepPlain(cursor: Cursor, text: string, index: number, delimiter: string): number {
  const char = text[index] ?? "";
  if (char === '"') {
    cursor.quoted = true;
    return 1;
  }
  if (char === delimiter) {
    closeField(cursor);
    return 1;
  }
  if (char === "\r" || char === "\n") {
    closeRecord(cursor);
    return char === "\r" && text[index + 1] === "\n" ? 2 : 1;
  }
  cursor.field += char;
  return 1;
}

function splitRecords(text: string, delimiter: string): string[][] {
  const cursor: Cursor = { records: [], record: [], field: "", quoted: false };
  let index = 0;
  while (index < text.length)
    index += cursor.quoted
      ? stepQuoted(cursor, text, index)
      : stepPlain(cursor, text, index, delimiter);
  if (cursor.field !== "" || cursor.record.length > 0) closeRecord(cursor);
  return cursor.records;
}

function isBlankRecord(record: string[]): boolean {
  return record.every((cell) => cell.trim() === "");
}

export function parseSheetCsv(raw: string): SheetData {
  const text = raw.startsWith(BOM) ? raw.slice(BOM.length) : raw;
  const records = splitRecords(text, detectDelimiter(text)).filter((r) => !isBlankRecord(r));
  const [headerRow, ...dataRows] = records;
  if (headerRow === undefined) return { headers: [], rows: [] };
  const headers = headerRow.map((header) => header.trim());
  const rows = dataRows.map((cells) => {
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = (cells[index] ?? "").trim();
    });
    return row;
  });
  return { headers, rows };
}

function findHeader(headers: string[], candidates: readonly string[]): string | null {
  const keyed = headers.map((header) => ({ header, key: variableKey(header) }));
  for (const candidate of candidates) {
    const hit = keyed.find((entry) => entry.key === candidate);
    if (hit !== undefined) return hit.header;
  }
  return null;
}

export function findPhoneHeader(headers: string[]): string | null {
  return findHeader(headers, WHATSAPP_BULK_PHONE_HEADERS);
}

export function findNameHeader(headers: string[]): string | null {
  return findHeader(headers, WHATSAPP_BULK_NAME_HEADERS);
}
