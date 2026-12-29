import { TELEPHONY_TIMEZONE } from "./constants";

const EXPLICIT_OFFSET = /[+-](?!00:?00$)\d{2}:?\d{2}$/;
const WALL_CLOCK = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)/;

const offsetName = new Intl.DateTimeFormat("en-US", {
  timeZone: TELEPHONY_TIMEZONE,
  timeZoneName: "longOffset",
});

function zoneOffsetMs(at: Date): number {
  const name = offsetName.formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "";
  const [, sign, hours, minutes] = /([+-])(\d{2}):(\d{2})/.exec(name) ?? [];
  if (sign === undefined) return 0;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000;
}

export function fromApiTime(raw: string): Date {
  if (EXPLICIT_OFFSET.test(raw)) return new Date(raw);
  const [, day, time] = WALL_CLOCK.exec(raw) ?? [];
  if (day === undefined) return new Date(Number.NaN);
  const wall = new Date(`${day}T${time}Z`);
  return new Date(wall.getTime() - zoneOffsetMs(wall));
}

export function toApiTime(at: Date): string {
  return new Date(at.getTime() + zoneOffsetMs(at)).toISOString();
}
