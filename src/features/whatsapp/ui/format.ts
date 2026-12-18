import { APP_LOCALE, formatDateTime } from "@/lib/formatDateTime";
import type { WhatsAppMessageRow } from "../types";
import { WA_STRINGS } from "./strings";

const BR_DDI = "55";
const BR_LANDLINE_DIGITS = 10;
const BR_MOBILE_DIGITS = 11;
const BYTES_PER_UNIT = 1024;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_WEEK = 7;
const SIZE_UNITS = ["B", "KB", "MB", "GB"] as const;

const digitsOf = (raw: string): string => raw.replace(/\D/g, "");

function formatBrazilNational(national: string): string {
  const ddd = national.slice(0, 2);
  const local = national.slice(2);
  const cut = local.length - 4;
  return `(${ddd}) ${local.slice(0, cut)}-${local.slice(cut)}`;
}

export function formatPhone(raw: string | null): string {
  if (raw === null) return "";
  const digits = digitsOf(raw);
  if (digits === "") return raw;
  if (digits.startsWith(BR_DDI)) {
    const national = digits.slice(BR_DDI.length);
    if (national.length === BR_LANDLINE_DIGITS || national.length === BR_MOBILE_DIGITS)
      return `+${BR_DDI} ${formatBrazilNational(national)}`;
  }
  return `+${digits}`;
}

export function contactLabel(row: {
  contactName: string | null;
  contactPhone: string | null;
}): string {
  const name = row.contactName?.trim() ?? "";
  if (name !== "") return name;
  const phone = formatPhone(row.contactPhone);
  return phone === "" ? WA_STRINGS.unknownContact : phone;
}

export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds))
    return "0:00";
  const whole = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(whole / SECONDS_PER_HOUR);
  const minutes = Math.floor((whole % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = whole % SECONDS_PER_MINUTE;
  const pad = (n: number): string => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "";
  let value = bytes;
  let unit = 0;
  while (value >= BYTES_PER_UNIT && unit < SIZE_UNITS.length - 1) {
    value /= BYTES_PER_UNIT;
    unit += 1;
  }
  const rounded = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${String(rounded).replace(".", ",")} ${SIZE_UNITS[unit]}`;
}

export function formatClock(iso: string, zone: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return formatDateTime(at, zone, { hour: "2-digit", minute: "2-digit", hour12: false });
}

const MS_PER_DAY = 86_400_000;
const dayFormatters = new Map<string, Intl.DateTimeFormat>();

export function dayNumber(value: Date, zone: string): number {
  let formatter = dayFormatters.get(zone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
    });
    dayFormatters.set(zone, formatter);
  }
  const part = (type: string): number =>
    Number(formatter.formatToParts(value).find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / MS_PER_DAY;
}

function dayDiff(at: Date, now: Date, zone: string): number {
  return dayNumber(now, zone) - dayNumber(at, zone);
}

export function formatDayLabel(iso: string, zone: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const diff = dayDiff(at, now, zone);
  if (diff === 0) return WA_STRINGS.today;
  if (diff === 1) return WA_STRINGS.yesterday;
  if (diff > 1 && diff < DAYS_PER_WEEK)
    return formatDateTime(at, zone, { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());
  return formatDateTime(at, zone, { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatListTime(iso: string | null, zone: string, now: Date = new Date()): string {
  if (iso === null) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const diff = dayDiff(at, now, zone);
  if (diff <= 0) return formatClock(iso, zone);
  if (diff === 1) return WA_STRINGS.yesterday;
  if (diff < DAYS_PER_WEEK)
    return new Intl.DateTimeFormat(APP_LOCALE, { weekday: "short", timeZone: zone }).format(at);
  return formatDateTime(at, zone, { day: "2-digit", month: "2-digit", year: "2-digit" });
}

export function formatRelativeMinutes(iso: string, now: Date = new Date()): string {
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return "";
  const minutes = Math.max(0, Math.floor((now.getTime() - at) / MS_PER_MINUTE));
  if (minutes < 1) return WA_STRINGS.justNow;
  if (minutes < MINUTES_PER_HOUR) return `há ${minutes} min`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return `há ${hours} h`;
  const days = Math.floor(hours / HOURS_PER_DAY);
  return `há ${days} ${days === 1 ? "dia" : "dias"}`;
}

export interface MessageDayGroup<T extends { sentAt: string }> {
  key: string;
  label: string;
  messages: T[];
}

export function groupMessagesByDay<T extends { sentAt: string }>(
  messages: readonly T[],
  zone: string,
  now: Date = new Date(),
): MessageDayGroup<T>[] {
  const groups: MessageDayGroup<T>[] = [];
  for (const message of messages) {
    const at = new Date(message.sentAt);
    if (Number.isNaN(at.getTime())) continue;
    const key = String(dayNumber(at, zone));
    const last = groups.at(-1);
    if (last !== undefined && last.key === key) {
      last.messages.push(message);
      continue;
    }
    groups.push({ key, label: formatDayLabel(message.sentAt, zone, now), messages: [message] });
  }
  return groups;
}

export type WhatsAppMessageLike = Pick<WhatsAppMessageRow, "sentAt">;
