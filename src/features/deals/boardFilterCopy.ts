export const BOARD_EMPTY_FILTERED_TITLE = "Nenhum negócio corresponde a estes filtros";
export const BOARD_EMPTY_FILTERED_BODY =
  "O quadro está mostrando apenas uma parte. Limpe os filtros para ver o funil inteiro de novo.";
export const BOARD_CLEAR_FILTERS = "Limpar filtros";

export const BOARD_EMPTY_UNSURE_TITLE = "Nada para mostrar aqui";
export const BOARD_EMPTY_UNSURE_BODY =
  "Este funil tem filtros aplicados. Limpe-os para ver tudo ou adicione um negócio.";

export const BOARD_EMPTY_TITLE = "Ainda não há negócios neste funil";
export const BOARD_EMPTY_BODY =
  "Um negócio é uma oportunidade: um valor, uma etapa e um responsável. Adicione o primeiro e ele aparece em uma das colunas de etapa abaixo.";

export const BOARD_CHIPS_LABEL = "Filtros aplicados";
export const BOARD_CLEAR_ALL = "Limpar tudo";

export function ownerChipLabel(name: string): string {
  return `Responsável: ${name}`;
}

export function savedFilterChipLabel(name: string): string {
  return `Filtro: ${name}`;
}

export function conditionChipLabel(count: number): string {
  return `${count} ${count === 1 ? "condição" : "condições"}`;
}
