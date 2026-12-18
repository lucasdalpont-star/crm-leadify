import type { ComboboxOption } from "@/components/ui/Combobox";
import type { SelectOption } from "@/components/ui/Select";

export const ALL_OWNERS_OPTION: ComboboxOption = { value: "", label: "Todos os responsáveis" };

export const DONE_FILTER_OPTIONS: SelectOption[] = [
  { value: "open", label: "Em aberto" },
  { value: "done", label: "Concluídas" },
  { value: "all", label: "Todas" },
];
