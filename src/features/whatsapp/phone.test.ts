import { describe, expect, test } from "vitest";
import {
  digitsOnly,
  formatPhoneE164,
  isGroupJid,
  jidFromPhone,
  phoneFromJid,
  phoneKey,
  phoneMatchTail,
  samePhone,
} from "./phone";

describe("phoneFromJid", () => {
  test("extracts digits from a user jid", () => {
    expect(phoneFromJid("5511999998888@s.whatsapp.net")).toBe("5511999998888");
  });
  test("drops the device suffix", () => {
    expect(phoneFromJid("5511999998888:12@s.whatsapp.net")).toBe("5511999998888");
  });
  test("returns null for groups, lids and short ids", () => {
    expect(phoneFromJid("120363025246125486@g.us")).toBeNull();
    expect(phoneFromJid("123456789012345@lid")).toBeNull();
    expect(phoneFromJid("123@s.whatsapp.net")).toBeNull();
  });
});

describe("jid helpers", () => {
  test("builds a jid from a formatted phone", () => {
    expect(jidFromPhone("+55 (11) 99999-8888")).toBe("5511999998888@s.whatsapp.net");
  });
  test("detects groups", () => {
    expect(isGroupJid("1203@g.us")).toBe(true);
    expect(isGroupJid("5511999998888@s.whatsapp.net")).toBe(false);
  });
  test("formats digits as E.164", () => {
    expect(formatPhoneE164("5511999998888")).toBe("+5511999998888");
    expect(digitsOnly("+55 11 9-9999-8888")).toBe("5511999998888");
  });
});

describe("phoneKey and samePhone", () => {
  test("matches with and without country code", () => {
    expect(samePhone("5511999998888", "(11) 99999-8888")).toBe(true);
  });
  test("matches with and without the ninth digit", () => {
    expect(samePhone("551199998888", "5511999998888")).toBe(true);
    expect(samePhone("(11) 9999-8888", "+55 11 99999-8888")).toBe(true);
  });
  test("matches with a leading zero before the area code", () => {
    expect(samePhone("011 99999-8888", "5511999998888")).toBe(true);
  });
  test("does not match different numbers or different area codes", () => {
    expect(samePhone("5511999998888", "5511999997777")).toBe(false);
    expect(samePhone("5511999998888", "5521999998888")).toBe(false);
  });
  test("keeps foreign numbers as plain digits", () => {
    expect(phoneKey("+351 912 345 678")).toBe("351912345678");
    expect(samePhone("+351912345678", "351912345678")).toBe(true);
  });
  test("rejects values that are too short", () => {
    expect(phoneKey("12345")).toBeNull();
    expect(samePhone("12345", "12345")).toBe(false);
  });
});

describe("phoneMatchTail", () => {
  test("returns the last eight digits", () => {
    expect(phoneMatchTail("+55 11 99999-8888")).toBe("99998888");
    expect(phoneMatchTail("123")).toBeNull();
  });
});
