import { DEFAULT_TIME_ZONE } from "@/constants/timeZone";

function dayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function todayInZone(timeZone: string | null, now: Date): string {
  const zone = timeZone || DEFAULT_TIME_ZONE;
  try {
    return dayIn(zone, now);
  } catch {
    return dayIn(DEFAULT_TIME_ZONE, now);
  }
}
