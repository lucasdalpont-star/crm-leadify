import { describe, expect, it } from "vitest";
import { toDialNumber } from "./phone";

describe("toDialNumber", () => {
  it.each([
    ["(11) 98765-4321", "+5511987654321"],
    ["(48) 3332-8530", "+554833328530"],
    ["011 98765-4321", "+5511987654321"],
    ["5511987654321", "+5511987654321"],
    ["+55 (11) 98765-4321", "+5511987654321"],
    ["+1 415 555 0100", "+14155550100"],
    ["(55) 99999-8888", "+5555999998888"],
  ])("turns %s into %s", (raw, expected) => {
    expect(toDialNumber(raw)).toBe(expected);
  });

  it.each(["", "1234", "98765-4321", "ramal 12", "+12", "(00) 98765-4321"])("refuses %s", (raw) => {
    expect(toDialNumber(raw)).toBeNull();
  });
});
