import { describe, expect, it } from "vitest";
import { isEmailAvailable } from "./emailAvailability";

const OFF = { googleConfigured: false, IMAP_ENABLED: false };

describe("isEmailAvailable", () => {
  it("is false with no mailbox and no provider enabled", () => {
    expect(isEmailAvailable(0, OFF)).toBe(false);
  });

  it("is true when a mailbox already exists", () => {
    expect(isEmailAvailable(1, OFF)).toBe(true);
  });

  it("is true when Google is configured", () => {
    expect(isEmailAvailable(0, { ...OFF, googleConfigured: true })).toBe(true);
  });

  it("is true when IMAP is enabled", () => {
    expect(isEmailAvailable(0, { ...OFF, IMAP_ENABLED: true })).toBe(true);
  });
});
