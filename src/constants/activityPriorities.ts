export const ACTIVITY_PRIORITIES = {
  low: { name: "Baixa", color: "#64748b" },
  medium: { name: "Média", color: "#f59e0b" },
  high: { name: "Alta", color: "#ef4444" },
} as const;

export type ActivityPriorityKey = keyof typeof ACTIVITY_PRIORITIES;

export const ACTIVITY_PRIORITY_KEYS = Object.keys(ACTIVITY_PRIORITIES) as ActivityPriorityKey[];

export function isActivityPriorityKey(v: string): v is ActivityPriorityKey {
  return v in ACTIVITY_PRIORITIES;
}
