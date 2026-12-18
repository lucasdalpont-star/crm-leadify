import { assertNever } from "@/types/result";

export type FilterSaveMode = "create" | "update" | "fork";

export function filterSaveMode(savedFilter?: { isOwn: boolean }): FilterSaveMode {
  if (savedFilter === undefined) return "create";
  return savedFilter.isOwn ? "update" : "fork";
}

export interface FilterSaveCopy {
  title: string;
  saveLabel: string;
  note: string | null;
}

export function filterSaveCopy(mode: FilterSaveMode): FilterSaveCopy {
  switch (mode) {
    case "create":
      return { title: "Criar novo filtro", saveLabel: "Salvar", note: null };
    case "update":
      return { title: "Editar filtro", saveLabel: "Salvar alterações", note: null };
    case "fork":
      return {
        title: "Salvar como novo filtro",
        saveLabel: "Salvar como novo",
        note: "Este filtro não é seu, então suas alterações serão salvas como um novo filtro.",
      };
    default:
      return assertNever(mode);
  }
}
