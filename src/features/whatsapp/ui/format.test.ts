import { describe, expect, it } from "vitest";
import {
  contactLabel,
  formatDayLabel,
  formatDuration,
  formatFileSize,
  formatListTime,
  formatPhone,
  formatRelativeMinutes,
  groupMessagesByDay,
} from "./format";

const ZONE = "America/Sao_Paulo";
const NOW = new Date("2026-12-18T15:00:00Z");

describe("formatPhone", () => {
  it("formats a Brazilian mobile number", () => {
    expect(formatPhone("5511987654321")).toBe("+55 (11) 98765-4321");
  });

  it("formats a Brazilian landline number", () => {
    expect(formatPhone("551133334444")).toBe("+55 (11) 3333-4444");
  });

  it("keeps foreign numbers as international digits", () => {
    expect(formatPhone("14155550123")).toBe("+14155550123");
  });

  it("ignores punctuation already in the number", () => {
    expect(formatPhone("+55 (21) 99999-0000")).toBe("+55 (21) 99999-0000");
  });

  it("returns an empty string for null", () => {
    expect(formatPhone(null)).toBe("");
  });
});

describe("contactLabel", () => {
  it("prefers the name", () => {
    expect(contactLabel({ contactName: " Ana ", contactPhone: "5511987654321" })).toBe("Ana");
  });

  it("falls back to the formatted phone", () => {
    expect(contactLabel({ contactName: null, contactPhone: "5511987654321" })).toBe(
      "+55 (11) 98765-4321",
    );
  });

  it("falls back to a generic label", () => {
    expect(contactLabel({ contactName: "  ", contactPhone: null })).toBe("Contato sem nome");
  });
});

describe("formatDuration", () => {
  it("formats seconds as m:ss", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(59.9)).toBe("0:59");
  });

  it("includes hours when needed", () => {
    expect(formatDuration(3725)).toBe("1:02:05");
  });

  it("handles missing and invalid values", () => {
    expect(formatDuration(null)).toBe("0:00");
    expect(formatDuration(Number.NaN)).toBe("0:00");
    expect(formatDuration(-5)).toBe("0:00");
  });
});

describe("formatFileSize", () => {
  it("formats bytes, KB and MB with a decimal comma", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1,5 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5 MB");
    expect(formatFileSize(16 * 1024 * 1024)).toBe("16 MB");
  });

  it("returns an empty string when the size is unknown", () => {
    expect(formatFileSize(null)).toBe("");
  });
});

describe("formatDayLabel", () => {
  it("labels today and yesterday", () => {
    expect(formatDayLabel("2026-12-18T12:00:00Z", ZONE, NOW)).toBe("Hoje");
    expect(formatDayLabel("2026-12-17T12:00:00Z", ZONE, NOW)).toBe("Ontem");
  });

  it("uses the weekday for the last week and the date after that", () => {
    expect(formatDayLabel("2026-12-15T12:00:00Z", ZONE, NOW)).toBe("Terça-feira");
    expect(formatDayLabel("2026-11-02T12:00:00Z", ZONE, NOW)).toBe("02/11/2026");
  });

  it("respects the viewer time zone at the day boundary", () => {
    expect(formatDayLabel("2026-12-18T01:30:00Z", ZONE, NOW)).toBe("Ontem");
  });
});

describe("formatListTime", () => {
  it("shows the clock for today, a label for yesterday and a date for older chats", () => {
    expect(formatListTime("2026-12-18T12:05:00Z", ZONE, NOW)).toBe("09:05");
    expect(formatListTime("2026-12-17T12:05:00Z", ZONE, NOW)).toBe("Ontem");
    expect(formatListTime("2026-10-01T12:05:00Z", ZONE, NOW)).toBe("01/10/26");
    expect(formatListTime(null, ZONE, NOW)).toBe("");
  });
});

describe("formatRelativeMinutes", () => {
  it("scales from minutes to days", () => {
    expect(formatRelativeMinutes("2026-12-18T14:59:40Z", NOW)).toBe("agora");
    expect(formatRelativeMinutes("2026-12-18T14:30:00Z", NOW)).toBe("há 30 min");
    expect(formatRelativeMinutes("2026-12-18T10:00:00Z", NOW)).toBe("há 5 h");
    expect(formatRelativeMinutes("2026-12-16T15:00:00Z", NOW)).toBe("há 2 dias");
  });
});

describe("groupMessagesByDay", () => {
  it("groups consecutive messages of the same local day", () => {
    const groups = groupMessagesByDay(
      [
        { sentAt: "2026-12-17T10:00:00Z" },
        { sentAt: "2026-12-17T20:00:00Z" },
        { sentAt: "2026-12-18T12:00:00Z" },
      ],
      ZONE,
      NOW,
    );
    expect(groups.map((g) => [g.label, g.messages.length])).toEqual([
      ["Ontem", 2],
      ["Hoje", 1],
    ]);
  });

  it("splits at local midnight, not UTC midnight", () => {
    const groups = groupMessagesByDay(
      [{ sentAt: "2026-12-18T02:30:00Z" }, { sentAt: "2026-12-18T03:30:00Z" }],
      ZONE,
      NOW,
    );
    expect(groups.map((g) => g.messages.length)).toEqual([1, 1]);
  });

  it("skips messages with an invalid date", () => {
    expect(groupMessagesByDay([{ sentAt: "nope" }], ZONE, NOW)).toEqual([]);
  });
});
