import { describe, expect, test } from "vitest";
import { normalizeBrazilPhone } from "./phoneBr";

describe("normalizeBrazilPhone", () => {
  test.each([
    ["11999998888", "5511999998888"],
    ["5511999998888", "5511999998888"],
    ["+55 (11) 99999-8888", "5511999998888"],
    ["011 99999-8888", "5511999998888"],
    ["(21) 98888-0002", "5521988880002"],
  ])("accepts %s", (raw, expected) => {
    expect(normalizeBrazilPhone(raw)).toEqual({ ok: true, phone: expected });
  });

  test("adds the ninth digit to old mobile numbers", () => {
    expect(normalizeBrazilPhone("1188887777")).toEqual({ ok: true, phone: "5511988887777" });
    expect(normalizeBrazilPhone("551188887777")).toEqual({ ok: true, phone: "5511988887777" });
  });

  test("rejects landlines", () => {
    expect(normalizeBrazilPhone("1133334444")).toEqual({ ok: false, reason: "landline" });
  });

  test("rejects wrong lengths, area codes and prefixes", () => {
    expect(normalizeBrazilPhone("")).toEqual({ ok: false, reason: "empty" });
    expect(normalizeBrazilPhone("abc")).toEqual({ ok: false, reason: "empty" });
    expect(normalizeBrazilPhone("12345")).toEqual({ ok: false, reason: "length" });
    expect(normalizeBrazilPhone("10999998888")).toEqual({ ok: false, reason: "area_code" });
    expect(normalizeBrazilPhone("11899998888")).toEqual({ ok: false, reason: "mobile_prefix" });
  });
});
