import { DEFAULT_TIME_ZONE } from "@/constants/timeZone";

export function resolveDisplayZone(zone: string | null | undefined): string {
  if (zone === null || zone === undefined || zone === "") return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}
