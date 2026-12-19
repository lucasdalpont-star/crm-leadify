import { describe, expect, test } from "vitest";
import { decideSend, isInsideWindow, nextWindowOpening, randomIntervalMs } from "./schedule";

const window = { startHour: 8, endHour: 20 };
const at = (iso: string): Date => new Date(iso);

describe("send window (America/Sao_Paulo)", () => {
  test("inside and outside the window", () => {
    expect(isInsideWindow(at("2026-03-10T15:00:00Z"), window)).toBe(true);
    expect(isInsideWindow(at("2026-03-10T10:59:00Z"), window)).toBe(false);
    expect(isInsideWindow(at("2026-03-10T23:00:00Z"), window)).toBe(false);
  });

  test("opens the same morning when it is too early", () => {
    expect(nextWindowOpening(at("2026-03-10T09:00:00Z"), window).toISOString()).toBe(
      "2026-03-10T11:00:00.000Z",
    );
  });

  test("opens the next morning when it is too late", () => {
    expect(nextWindowOpening(at("2026-03-10T23:30:00Z"), window).toISOString()).toBe(
      "2026-03-11T11:00:00.000Z",
    );
  });

  test("late night in UTC is still the same Sao Paulo day", () => {
    expect(nextWindowOpening(at("2026-03-11T01:00:00Z"), window).toISOString()).toBe(
      "2026-03-11T11:00:00.000Z",
    );
  });
});

describe("decideSend", () => {
  const base = { window, dailyLimit: 200 };

  test("sends inside the window under the limit", () => {
    expect(decideSend({ ...base, now: at("2026-03-10T15:00:00Z"), sentToday: 199 })).toEqual({
      kind: "send",
    });
  });

  test("waits for tomorrow when the daily limit is reached", () => {
    const decision = decideSend({ ...base, now: at("2026-03-10T15:00:00Z"), sentToday: 200 });
    expect(decision).toEqual({ kind: "wait", until: at("2026-03-11T11:00:00Z") });
  });

  test("waits for the window outside it", () => {
    const decision = decideSend({ ...base, now: at("2026-03-10T23:30:00Z"), sentToday: 0 });
    expect(decision).toEqual({ kind: "wait", until: at("2026-03-11T11:00:00Z") });
  });
});

describe("randomIntervalMs", () => {
  test("stays within the configured range", () => {
    expect(randomIntervalMs(20, 60, () => 0)).toBe(20_000);
    expect(randomIntervalMs(20, 60, () => 0.5)).toBe(40_000);
    expect(randomIntervalMs(20, 60, () => 0.999999)).toBeLessThanOrEqual(60_000);
  });
});
