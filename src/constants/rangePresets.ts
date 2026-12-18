export const RANGE_PRESET_KEYS = [
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "next_month",
  "this_quarter",
  "this_year",
] as const;

export type RangePresetKey = (typeof RANGE_PRESET_KEYS)[number];

export const RANGE_PRESET_LABELS: Record<RangePresetKey, string> = {
  this_week: "Esta semana",
  last_week: "Semana passada",
  this_month: "Este mês",
  last_month: "Mês passado",
  next_month: "Próximo mês",
  this_quarter: "Este trimestre",
  this_year: "Este ano",
};
