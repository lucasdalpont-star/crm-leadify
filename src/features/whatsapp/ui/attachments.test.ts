import { describe, expect, it } from "vitest";
import { canCaption, kindForFile, maxBytesFor, validateAttachment } from "./attachments";

const file = (name: string, type: string) => ({ name, type });

describe("kindForFile", () => {
  it("sends .gif files as gif", () => {
    expect(kindForFile(file("festa.gif", "image/gif"))).toBe("gif");
    expect(kindForFile(file("festa.GIF", ""))).toBe("gif");
  });

  it("detects images, videos, audios and falls back to document", () => {
    expect(kindForFile(file("a.png", "image/png"))).toBe("image");
    expect(kindForFile(file("a.mp4", "video/mp4"))).toBe("video");
    expect(kindForFile(file("a.mp3", "audio/mpeg"))).toBe("audio");
    expect(kindForFile(file("a.pdf", "application/pdf"))).toBe("document");
    expect(kindForFile(file("a", ""))).toBe("document");
  });
});

describe("validateAttachment", () => {
  it("rejects empty files", () => {
    expect(validateAttachment({ size: 0 }, "image")).toBe("O arquivo está vazio.");
  });

  it("rejects files above the backend limit with a readable size", () => {
    const over = maxBytesFor("image") + 1;
    expect(validateAttachment({ size: over }, "image")).toBe(
      "O arquivo passa do limite de 16 MB para este tipo.",
    );
  });

  it("accepts files at the limit", () => {
    expect(validateAttachment({ size: maxBytesFor("video") }, "video")).toBeNull();
  });

  it("gives documents the larger limit", () => {
    expect(maxBytesFor("document")).toBeGreaterThan(maxBytesFor("image"));
  });
});

describe("canCaption", () => {
  it("allows captions on media and documents but not on audio", () => {
    expect(canCaption("image")).toBe(true);
    expect(canCaption("document")).toBe(true);
    expect(canCaption("voice")).toBe(false);
    expect(canCaption("audio")).toBe(false);
  });
});
