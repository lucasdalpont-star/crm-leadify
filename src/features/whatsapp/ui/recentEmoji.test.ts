import { describe, expect, it } from "vitest";
import { EMOJI_CATEGORIES, searchEmojis } from "./emojiData";
import {
  pushRecent,
  RECENT_EMOJI_KEY,
  RECENT_EMOJI_LIMIT,
  readRecent,
  writeRecent,
} from "./recentEmoji";

describe("pushRecent", () => {
  it("moves a repeated emoji to the front without duplicating it", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });

  it("caps the list", () => {
    const many = Array.from({ length: RECENT_EMOJI_LIMIT }, (_, i) => String(i));
    expect(pushRecent(many, "novo")).toHaveLength(RECENT_EMOJI_LIMIT);
  });
});

describe("readRecent and writeRecent", () => {
  it("round-trips through storage", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    writeRecent(storage, ["😀", "👍"]);
    expect(store.get(RECENT_EMOJI_KEY)).toBe(JSON.stringify(["😀", "👍"]));
    expect(readRecent(storage)).toEqual(["😀", "👍"]);
  });

  it("ignores corrupt or missing storage", () => {
    expect(readRecent(null)).toEqual([]);
    expect(readRecent({ getItem: () => "{oops" })).toEqual([]);
    expect(readRecent({ getItem: () => JSON.stringify({ a: 1 }) })).toEqual([]);
  });
});

describe("searchEmojis", () => {
  it("finds emojis by accent-free Portuguese keyword", () => {
    expect(searchEmojis("coracao", EMOJI_CATEGORIES)).toContain("❤️");
    expect(searchEmojis("joinha", EMOJI_CATEGORIES)).toContain("👍");
  });

  it("returns nothing for an empty query", () => {
    expect(searchEmojis("  ", EMOJI_CATEGORIES)).toEqual([]);
  });
});
