import { describe, expect, it } from "vitest";
import { extensionForMime, pickRecorderMimeType, voiceFileName } from "./recorder";

describe("pickRecorderMimeType", () => {
  it("prefers ogg with opus", () => {
    expect(pickRecorderMimeType(() => true)).toBe("audio/ogg;codecs=opus");
  });

  it("falls back to webm with opus when ogg is not supported", () => {
    expect(pickRecorderMimeType((m) => m.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
  });

  it("falls back to mp4 on browsers that only record AAC", () => {
    expect(pickRecorderMimeType((m) => m === "audio/mp4")).toBe("audio/mp4");
  });

  it("returns null when nothing is supported", () => {
    expect(pickRecorderMimeType(() => false)).toBeNull();
  });
});

describe("extensionForMime", () => {
  it("maps containers to extensions ignoring codecs", () => {
    expect(extensionForMime("audio/ogg;codecs=opus")).toBe("ogg");
    expect(extensionForMime("audio/webm;codecs=opus")).toBe("webm");
    expect(extensionForMime("audio/mp4")).toBe("m4a");
    expect(extensionForMime("application/x-unknown")).toBe("bin");
  });
});

describe("voiceFileName", () => {
  it("builds a stable file name from the mime type and clock", () => {
    expect(voiceFileName("audio/ogg;codecs=opus", new Date(1000))).toBe("voz-1000.ogg");
  });
});
