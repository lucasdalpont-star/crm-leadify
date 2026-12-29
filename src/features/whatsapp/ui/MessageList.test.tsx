// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { existsSync, readFileSync } from "node:fs";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageList } from "./MessageList";
import { WA_STRINGS } from "./strings";

afterEach(cleanup);

describe("MessageList wallpaper", () => {
  it("paints the wallpaper on the scroll area and keeps the empty notice on a chip", () => {
    render(
      <MessageList
        messages={[]}
        zone="America/Sao_Paulo"
        canReply
        locals={new Map()}
        canLoadOlder={false}
        loadingOlder={false}
        olderFailed={false}
        onLoadOlder={vi.fn()}
        onReply={vi.fn()}
        onReact={vi.fn()}
        onCopy={vi.fn()}
      />,
    );
    const notice = screen.getByText(WA_STRINGS.noMessages);
    expect(notice.closest(".wa-wallpaper")).toHaveClass("overflow-y-auto");
    expect(notice).toHaveClass("bg-card/95");
  });

  it("points both themes at a self hosted tile that exists", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    for (const theme of ["light", "dark"]) {
      const path = `/whatsapp-wallpaper-${theme}.svg`;
      expect(css).toContain(`url("${path}")`);
      expect(existsSync(`public${path}`)).toBe(true);
    }
  });
});
