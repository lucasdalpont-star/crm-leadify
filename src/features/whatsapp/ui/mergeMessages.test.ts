import { describe, expect, it } from "vitest";
import type { WhatsAppMessageRow } from "../types";
import { mergeMessages } from "./mergeMessages";

const row = (id: string, sentAt: string, text = id): WhatsAppMessageRow => ({
  id,
  waMessageId: id,
  direction: "inbound",
  type: "text",
  text,
  media: null,
  mediaFailed: false,
  latitude: null,
  longitude: null,
  quoted: null,
  reactions: [],
  status: "delivered",
  error: null,
  sentAt,
  sentByUserId: null,
  sentByName: null,
  editedAt: null,
  deleted: false,
});

describe("mergeMessages", () => {
  it("orders older pages before the latest page", () => {
    const merged = mergeMessages(
      [row("a", "2026-01-01T10:00:00Z")],
      [row("b", "2026-01-02T10:00:00Z")],
    );
    expect(merged.map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("prefers the freshest copy of a message that appears twice", () => {
    const merged = mergeMessages(
      [row("a", "2026-01-01T10:00:00Z", "velho")],
      [row("a", "2026-01-01T10:00:00Z", "novo")],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.text).toBe("novo");
  });
});
