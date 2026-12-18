export const BULK_MOVE_DESCRIPTION =
  "A etapa muda para todos da equipe. Não há como desfazer: para voltar, é preciso fazer outra movimentação em massa.";

export function bulkMoveTitle(count: number, stageName: string): string {
  const unit = count === 1 ? "negócio" : "negócios";
  return `Mover ${count} ${unit} para ${stageName}?`;
}
