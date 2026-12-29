import { describe, expect, it } from "vitest";
import { stickerFrame } from "./stickerImage";

describe("stickerFrame", () => {
  it("contains the picture inside a transparent 512 square, keeping proportion", () => {
    expect(stickerFrame(1024, 512)).toEqual({ x: 0, y: 128, width: 512, height: 256 });
    expect(stickerFrame(100, 200)).toEqual({ x: 128, y: 0, width: 256, height: 512 });
    expect(stickerFrame(512, 512)).toEqual({ x: 0, y: 0, width: 512, height: 512 });
  });
});
