import { describe, expect, it } from "vitest";
import { nextRate, rateLabel } from "./AudioPlayer";

describe("playback speed", () => {
  it("cycles 1x, 1.5x, 2x and back", () => {
    expect(nextRate(1)).toBe(1.5);
    expect(nextRate(1.5)).toBe(2);
    expect(nextRate(2)).toBe(1);
  });

  it("labels with a decimal comma", () => {
    expect(rateLabel(1.5)).toBe("1,5x");
    expect(rateLabel(1)).toBe("1x");
  });
});
