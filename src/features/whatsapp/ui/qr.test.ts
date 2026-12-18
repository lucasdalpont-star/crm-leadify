import { describe, expect, it } from "vitest";
import { qrImageSrc, qrSecondsLeft } from "./qr";

describe("qrImageSrc", () => {
  it("wraps raw base64 into a data URL", () => {
    expect(qrImageSrc("AAAA")).toBe("data:image/png;base64,AAAA");
  });

  it("keeps values that already are data URLs", () => {
    expect(qrImageSrc("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
  });
});

describe("qrSecondsLeft", () => {
  it("counts down from the TTL and stops at zero", () => {
    expect(qrSecondsLeft(0, 0, 120_000)).toBe(120);
    expect(qrSecondsLeft(0, 30_500, 120_000)).toBe(90);
    expect(qrSecondsLeft(0, 500_000, 120_000)).toBe(0);
  });
});
