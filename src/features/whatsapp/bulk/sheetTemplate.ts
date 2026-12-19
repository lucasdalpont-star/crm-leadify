export const TEMPLATE_FILE_NAME = "modelo-envio-em-massa.csv";
export const TEMPLATE_MIME = "text/csv;charset=utf-8";
const BOM = "﻿";
const TEMPLATE_DELIMITER = ";";
const TEMPLATE_ROWS: readonly (readonly string[])[] = [
  ["telefone", "nome"],
  ["5511999990001", "Maria (exemplo)"],
  ["(21) 98888-0002", "João (exemplo)"],
  ["31977770003", "Ana (exemplo)"],
];

export function buildTemplateCsv(): string {
  return `${BOM}${TEMPLATE_ROWS.map((row) => row.join(TEMPLATE_DELIMITER)).join("\r\n")}\r\n`;
}
