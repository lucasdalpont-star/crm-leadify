export const RECENT_EMOJI_KEY = "wa-recent-emoji";
export const RECENT_EMOJI_LIMIT = 24;

export function pushRecent(current: readonly string[], emoji: string): string[] {
  return [emoji, ...current.filter((e) => e !== emoji)].slice(0, RECENT_EMOJI_LIMIT);
}

export function readRecent(storage: Pick<Storage, "getItem"> | null): string[] {
  if (storage === null) return [];
  try {
    const raw = storage.getItem(RECENT_EMOJI_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e): e is string => typeof e === "string").slice(0, RECENT_EMOJI_LIMIT);
  } catch {
    return [];
  }
}

export function writeRecent(
  storage: Pick<Storage, "setItem"> | null,
  list: readonly string[],
): void {
  if (storage === null) return;
  try {
    storage.setItem(RECENT_EMOJI_KEY, JSON.stringify(list));
  } catch {
    return;
  }
}

export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
