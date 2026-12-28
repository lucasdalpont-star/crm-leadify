import { timingSafeEqual } from "node:crypto";

export function secretMatches(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  const sameLength = a.length === b.length;
  const equal = timingSafeEqual(a, sameLength ? b : a);
  return sameLength && equal;
}
