import { WHATSAPP_BULK_TIMEZONE } from "@/constants/whatsappBulk";

export interface SendWindow {
  startHour: number;
  endHour: number;
}

export type SendDecision = { kind: "send" } | { kind: "wait"; until: Date };

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
}

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: WHATSAPP_BULK_TIMEZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

function localParts(at: Date): LocalParts & { offsetMs: number } {
  const parts = Object.fromEntries(
    formatter.formatToParts(at).map((part) => [part.type, Number(part.value)]),
  ) as Record<string, number>;
  const asUtc = Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  const truncated = Math.floor(at.getTime() / 1000) * 1000;
  return {
    year: parts.year ?? 0,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: parts.hour ?? 0,
    offsetMs: asUtc - truncated,
  };
}

function localHourAt(at: Date, dayOffset: number, hour: number): Date {
  const parts = localParts(at);
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day + dayOffset, hour, 0, 0);
  const guess = new Date(wall - parts.offsetMs);
  const corrected = localParts(guess);
  return new Date(wall - corrected.offsetMs);
}

export function isInsideWindow(at: Date, window: SendWindow): boolean {
  const hour = localParts(at).hour;
  return hour >= window.startHour && hour < window.endHour;
}

export function nextWindowOpening(at: Date, window: SendWindow): Date {
  const hour = localParts(at).hour;
  return localHourAt(at, hour < window.startHour ? 0 : 1, window.startHour);
}

export function decideSend(args: {
  now: Date;
  window: SendWindow;
  sentToday: number;
  dailyLimit: number;
}): SendDecision {
  const { now, window } = args;
  if (!isInsideWindow(now, window)) return { kind: "wait", until: nextWindowOpening(now, window) };
  if (args.sentToday >= args.dailyLimit)
    return { kind: "wait", until: localHourAt(now, 1, window.startHour) };
  return { kind: "send" };
}

export function randomIntervalMs(
  minSeconds: number,
  maxSeconds: number,
  random: () => number = Math.random,
): number {
  const low = Math.min(minSeconds, maxSeconds);
  const high = Math.max(minSeconds, maxSeconds);
  return Math.round((low + random() * (high - low)) * 1000);
}
