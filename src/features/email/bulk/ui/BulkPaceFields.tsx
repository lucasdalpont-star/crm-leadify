"use client";

import { Input } from "@/components/ui/Input";
import {
  EMAIL_BULK_DEFAULT_DAILY_LIMIT,
  EMAIL_BULK_DEFAULT_INTERVAL_MAX_SECONDS,
  EMAIL_BULK_DEFAULT_INTERVAL_MIN_SECONDS,
  EMAIL_BULK_DEFAULT_WINDOW_END_HOUR,
  EMAIL_BULK_DEFAULT_WINDOW_START_HOUR,
} from "@/constants/emailBulk";
import { BULK_EMAIL_STRINGS as S } from "./strings";

const SECONDS = 60;

export interface PaceState {
  min: string;
  max: string;
  daily: string;
  start: string;
  end: string;
}

export const DEFAULT_PACE: PaceState = {
  min: String(EMAIL_BULK_DEFAULT_INTERVAL_MIN_SECONDS / SECONDS),
  max: String(EMAIL_BULK_DEFAULT_INTERVAL_MAX_SECONDS / SECONDS),
  daily: String(EMAIL_BULK_DEFAULT_DAILY_LIMIT),
  start: String(EMAIL_BULK_DEFAULT_WINDOW_START_HOUR),
  end: String(EMAIL_BULK_DEFAULT_WINDOW_END_HOUR),
};

export function toSettings(pace: PaceState) {
  return {
    intervalMinSeconds: Math.round(Number(pace.min) * SECONDS),
    intervalMaxSeconds: Math.round(Number(pace.max) * SECONDS),
    dailyLimit: Number(pace.daily),
    windowStartHour: Number(pace.start),
    windowEndHour: Number(pace.end),
  };
}

const FIELDS: [keyof PaceState, string][] = [
  ["min", S.intervalMin],
  ["max", S.intervalMax],
  ["daily", S.dailyLimit],
  ["start", S.windowStart],
  ["end", S.windowEnd],
];

export function BulkPaceFields({
  value,
  onChange,
}: {
  value: PaceState;
  onChange: (next: PaceState) => void;
}): React.ReactNode {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{S.pace}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([key, label]) => (
          <label key={key} htmlFor={`bulk-email-${key}`} className="space-y-1 text-sm">
            <span>{label}</span>
            <Input
              id={`bulk-email-${key}`}
              type="number"
              inputMode="numeric"
              value={value[key]}
              onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{S.paceHint}</p>
    </fieldset>
  );
}
