export function formatCreatedOn(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
