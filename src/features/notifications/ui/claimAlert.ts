const STORAGE_KEY = "wd_open_alerts";
const LOCK_NAME = "wd_open_alerts";
const REMEMBERED = 50;

function claimInStorage(id: string): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    const seen = Array.isArray(stored) ? (stored as unknown[]) : [];
    if (seen.includes(id)) return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...seen, id].slice(-REMEMBERED)));
    return true;
  } catch {
    return true;
  }
}

export async function claimAlert(id: string): Promise<boolean> {
  const locks = (globalThis.navigator as { locks?: LockManager } | undefined)?.locks;
  if (locks === undefined) return claimInStorage(id);
  return locks.request(LOCK_NAME, () => claimInStorage(id));
}
