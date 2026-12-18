export const BULK_ARCHIVE_DESCRIPTION =
  "Os negócios arquivados saem desta lista, mas continuam na aba Arquivados, onde podem ser desarquivados.";

export function bulkArchiveTitle(count: number): string {
  const unit = count === 1 ? "negócio" : "negócios";
  return `Arquivar ${count} ${unit}?`;
}
