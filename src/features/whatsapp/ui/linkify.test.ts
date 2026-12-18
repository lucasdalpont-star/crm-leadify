import { describe, expect, it } from "vitest";
import { hrefFor, mapsUrl, splitLinks } from "./linkify";

describe("splitLinks", () => {
  it("returns plain text untouched", () => {
    expect(splitLinks("oi tudo bem")).toEqual([{ kind: "text", value: "oi tudo bem" }]);
  });

  it("extracts links and keeps the text around them", () => {
    expect(splitLinks("veja https://exemplo.com/a?b=1 agora")).toEqual([
      { kind: "text", value: "veja " },
      { kind: "link", value: "https://exemplo.com/a?b=1" },
      { kind: "text", value: " agora" },
    ]);
  });

  it("leaves trailing punctuation outside the link", () => {
    expect(splitLinks("acesse www.exemplo.com.br.")).toEqual([
      { kind: "text", value: "acesse " },
      { kind: "link", value: "www.exemplo.com.br" },
      { kind: "text", value: "." },
    ]);
  });

  it("keeps line breaks in the text parts", () => {
    expect(splitLinks("a\nhttp://x.co\nb")).toEqual([
      { kind: "text", value: "a\n" },
      { kind: "link", value: "http://x.co" },
      { kind: "text", value: "\nb" },
    ]);
  });
});

describe("hrefFor", () => {
  it("adds https when the scheme is missing", () => {
    expect(hrefFor("www.exemplo.com")).toBe("https://www.exemplo.com");
    expect(hrefFor("http://exemplo.com")).toBe("http://exemplo.com");
  });
});

describe("mapsUrl", () => {
  it("points to the coordinates", () => {
    expect(mapsUrl(-23.55, -46.63)).toBe("https://www.google.com/maps?q=-23.55,-46.63");
  });
});
