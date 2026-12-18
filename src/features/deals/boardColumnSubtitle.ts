export function stageSubtitle(formattedValue: string, dealCount: number): string {
  const unit = dealCount === 1 ? "negócio" : "negócios";
  return `${formattedValue} · ${dealCount} ${unit}`;
}
