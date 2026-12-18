export const ACTIVITY_SCOPE_CHIPS_LABEL = "Escopo aplicado";
export const ACTIVITY_PIPELINE_CHIP_FALLBACK = "Filtro de funil";
export const ACTIVITY_PIPELINE_CHIP_REMOVE = "Remover filtro de funil";
export const ACTIVITY_DONE_BASIS_CHIP = "Datas: conclusão";
export const ACTIVITY_DONE_BASIS_CHIP_REMOVE = "Filtrar datas pelo vencimento";

export function activityPipelineChipLabel(name: string | null): string {
  return name === null ? ACTIVITY_PIPELINE_CHIP_FALLBACK : `Funil: ${name}`;
}
