import { EMAIL_BULK_TIMEZONE } from "@/constants/emailBulk";
import { nextWindowOpening, type SendWindow } from "@/features/whatsapp/bulk/schedule";

export type BulkSendDecision = { kind: "send" } | { kind: "wait"; until: Date };

const WEEKEND = new Set(["Sat", "Sun"]);

const weekday = new Intl.DateTimeFormat("en-US", {
  timeZone: EMAIL_BULK_TIMEZONE,
  weekday: "short",
});

const hourOfDay = new Intl.DateTimeFormat("en-US", {
  timeZone: EMAIL_BULK_TIMEZONE,
  hourCycle: "h23",
  hour: "numeric",
});

export function isBusinessTime(at: Date, window: SendWindow): boolean {
  const hour = Number(hourOfDay.format(at));
  return !WEEKEND.has(weekday.format(at)) && hour >= window.startHour && hour < window.endHour;
}

export function nextBusinessOpening(at: Date, window: SendWindow): Date {
  let opening = nextWindowOpening(at, window);
  while (WEEKEND.has(weekday.format(opening))) opening = nextWindowOpening(opening, window);
  return opening;
}

function afterToday(now: Date, window: SendWindow): Date {
  const closed = { startHour: window.startHour, endHour: window.startHour };
  let opening = nextBusinessOpening(now, closed);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: EMAIL_BULK_TIMEZONE });
  while (today.format(opening) === today.format(now))
    opening = nextBusinessOpening(opening, window);
  return opening;
}

export function decideBulkSend(args: {
  now: Date;
  window: SendWindow;
  sentToday: number;
  dailyLimit: number;
}): BulkSendDecision {
  const { now, window } = args;
  if (args.sentToday >= args.dailyLimit) return { kind: "wait", until: afterToday(now, window) };
  if (!isBusinessTime(now, window))
    return { kind: "wait", until: nextBusinessOpening(now, window) };
  return { kind: "send" };
}
