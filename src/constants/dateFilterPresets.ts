export const DATE_PRESET_KEYS = [
  "today",
  "yesterday",
  "tomorrow",
  "this_week",
  "last_week",
  "next_week",
  "this_month",
  "last_month",
  "next_month",
  "last_7_days",
  "next_7_days",
  "last_30_days",
  "next_30_days",
] as const;
export type DatePresetKey = (typeof DATE_PRESET_KEYS)[number];

export const DATE_PRESET_LABELS: Record<DatePresetKey, string> = {
  today: "Hoje",
  yesterday: "Ontem",
  tomorrow: "Amanhã",
  this_week: "Esta semana",
  last_week: "Semana passada",
  next_week: "Próxima semana",
  this_month: "Este mês",
  last_month: "Mês passado",
  next_month: "Próximo mês",
  last_7_days: "Últimos 7 dias",
  next_7_days: "Próximos 7 dias",
  last_30_days: "Últimos 30 dias",
  next_30_days: "Próximos 30 dias",
};

export function isDatePreset(value: string): value is DatePresetKey {
  return (DATE_PRESET_KEYS as readonly string[]).includes(value);
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value: string): boolean {
  const m = CALENDAR_DATE.exec(value);
  if (m === null) return false;
  const [, y, mo, d] = m;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    Number(y) >= 1 &&
    parsed.getUTCFullYear() === Number(y) &&
    parsed.getUTCMonth() + 1 === Number(mo) &&
    parsed.getUTCDate() === Number(d)
  );
}

export function isDateConditionValue(value: string): boolean {
  return isDatePreset(value) || isCalendarDate(value);
}
