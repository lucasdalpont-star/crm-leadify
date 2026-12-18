import { describe, expect, it } from "vitest";
import { parseWaView, waConversationHref, waListHref } from "./routes";

describe("parseWaView", () => {
  it("accepts the known views and defaults to inbox", () => {
    expect(parseWaView("mine")).toBe("mine");
    expect(parseWaView("archived")).toBe("archived");
    expect(parseWaView("unassigned")).toBe("unassigned");
    expect(parseWaView("x")).toBe("inbox");
    expect(parseWaView(undefined)).toBe("inbox");
    expect(parseWaView(["mine"])).toBe("inbox");
  });
});

describe("hrefs", () => {
  it("builds list and conversation links with the view query", () => {
    expect(waListHref(null)).toBe("/inbox/whatsapp");
    expect(waListHref("a1", "mine")).toBe("/inbox/whatsapp/a1?view=mine");
    expect(waConversationHref("a1", "c1")).toBe("/inbox/whatsapp/a1/c1");
    expect(waConversationHref("a1", "c1", "archived")).toBe("/inbox/whatsapp/a1/c1?view=archived");
  });
});
