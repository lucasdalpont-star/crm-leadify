// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { WhatsAppConversationRow } from "../types";
import { ConversationRow } from "./ConversationRow";

afterEach(cleanup);

const row: WhatsAppConversationRow = {
  id: "c1",
  accountId: "a1",
  isGroup: false,
  contactName: null,
  contactPhone: "5511987654321",
  contactAvatarUrl: null,
  personId: "p1",
  personName: "Ana Souza",
  dealId: "d1",
  dealTitle: "Plano anual",
  assignedUserId: null,
  assignedUserName: null,
  lastMessageAt: "2026-12-18T12:05:00Z",
  lastMessagePreview: "Imagem",
  unreadCount: 3,
  archived: false,
};

it("shows the formatted phone, unread counter, preview and linked badges", () => {
  render(
    <ul>
      <ConversationRow
        conversation={row}
        view="inbox"
        active={false}
        zone="America/Sao_Paulo"
        accountName={null}
      />
    </ul>,
  );
  expect(screen.getByText("+55 (11) 98765-4321")).toBeInTheDocument();
  expect(screen.getByRole("status", { name: "3 mensagens não lidas" })).toHaveTextContent("3");
  expect(screen.getByText("Imagem")).toBeInTheDocument();
  expect(screen.getByText("Ana Souza")).toBeInTheDocument();
  expect(screen.getByText("Plano anual")).toBeInTheDocument();
  expect(screen.getByRole("link")).toHaveAttribute("href", "/inbox/whatsapp/a1/c1");
});

it("marks the open conversation and keeps the view in the link", () => {
  render(
    <ul>
      <ConversationRow
        conversation={{ ...row, unreadCount: 0, contactName: "Ana", lastMessagePreview: "oi" }}
        view="mine"
        active
        zone="America/Sao_Paulo"
        accountName="Comercial"
      />
    </ul>,
  );
  const link = screen.getByRole("link");
  expect(link).toHaveAttribute("aria-current", "page");
  expect(link).toHaveAttribute("href", "/inbox/whatsapp/a1/c1?view=mine");
  expect(screen.getByText("Comercial")).toBeInTheDocument();
  expect(screen.queryByRole("status")).toBeNull();
});
