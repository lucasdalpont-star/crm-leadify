// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WhatsAppMessageRow } from "../types";
import { MessageBubble } from "./MessageBubble";
import { WA_STRINGS } from "./strings";

afterEach(cleanup);

const own = (over: Partial<WhatsAppMessageRow> = {}): WhatsAppMessageRow => ({
  id: "m1",
  waMessageId: "w1",
  direction: "outbound",
  type: "text",
  text: "ola",
  media: null,
  mediaFailed: false,
  latitude: null,
  longitude: null,
  quoted: null,
  reactions: [],
  status: "sent",
  error: null,
  sentAt: new Date().toISOString(),
  sentByUserId: "u1",
  sentByName: null,
  editedAt: null,
  deleted: false,
  ...over,
});

async function openMenu(message: WhatsAppMessageRow, userId = "u1") {
  render(
    <ul>
      <MessageBubble
        message={message}
        zone="America/Sao_Paulo"
        canReply
        local={null}
        onReply={vi.fn()}
        onReact={vi.fn()}
        onCopy={vi.fn()}
        onJumpTo={vi.fn()}
        changes={{ actor: { userId, canManage: false }, onEdit: vi.fn(), onDelete: vi.fn() }}
      />
    </ul>,
  );
  await userEvent.click(screen.getByRole("button", { name: WA_STRINGS.menu }));
}

const item = (name: string) => screen.queryByRole("menuitem", { name });

describe("MessageBubble changes", () => {
  it("offers edit and delete on a recent message of mine", async () => {
    await openMenu(own());
    expect(item(WA_STRINGS.edit)).toBeInTheDocument();
    expect(item(WA_STRINGS.deleteForAll)).toBeInTheDocument();
  });

  it("drops edit after 15 minutes", async () => {
    await openMenu(own({ sentAt: new Date(Date.now() - 16 * 60_000).toISOString() }));
    expect(item(WA_STRINGS.edit)).not.toBeInTheDocument();
    expect(item(WA_STRINGS.deleteForAll)).toBeInTheDocument();
  });

  it("offers neither on a colleague's message", async () => {
    await openMenu(own(), "u2");
    expect(item(WA_STRINGS.edit)).not.toBeInTheDocument();
    expect(item(WA_STRINGS.deleteForAll)).not.toBeInTheDocument();
  });

  it("shows edited and deleted states", () => {
    const props = {
      zone: "America/Sao_Paulo",
      canReply: true,
      local: null,
      onReply: vi.fn(),
      onReact: vi.fn(),
      onCopy: vi.fn(),
      onJumpTo: vi.fn(),
    };
    render(
      <ul>
        <MessageBubble {...props} message={own({ editedAt: new Date().toISOString() })} />
        <MessageBubble {...props} message={own({ id: "m2", deleted: true, text: null })} />
      </ul>,
    );
    expect(screen.getByText(WA_STRINGS.edited)).toBeInTheDocument();
    expect(screen.getByText(WA_STRINGS.deleted)).toBeInTheDocument();
  });
});
