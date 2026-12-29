// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const toastError = vi.fn();
const mutate = vi.fn();
let onSuccess: (result: unknown) => void = () => undefined;

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { error: (m: string) => toastError(m) } }));
vi.mock("@/lib/trpc-client", () => ({
  trpc: {
    whatsapp: {
      openChat: {
        useMutation: (options: { onSuccess: (result: unknown) => void }) => {
          onSuccess = options.onSuccess;
          return { mutate, isPending: false };
        },
      },
    },
  },
}));

import { WA_STRINGS } from "./strings";
import { WhatsAppAccessProvider } from "./WhatsAppAccessProvider";
import { WhatsAppButton } from "./WhatsAppButton";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
});

function renderButton(enabled = true) {
  render(
    <WhatsAppAccessProvider enabled={enabled} canManage={false} userId="u1">
      <WhatsAppButton personId="p1" dealId="d1" phone="11987654321" />
    </WhatsAppAccessProvider>,
  );
}

const click = () =>
  fireEvent.click(
    screen.getByRole("button", { name: WA_STRINGS.chatButton.ariaLabel("11987654321") }),
  );

describe("WhatsAppButton", () => {
  it("is absent when WhatsApp is not configured", () => {
    renderButton(false);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens the conversation ready to type", () => {
    renderButton();
    click();
    expect(mutate).toHaveBeenCalledWith({
      personId: "p1",
      dealId: "d1",
      phone: "11987654321",
      accountId: undefined,
    });
    onSuccess({ kind: "open", accountId: "a1", conversationId: "c1" });
    expect(push).toHaveBeenCalledWith("/inbox/whatsapp/a1/c1?compose=1");
  });

  it("warns instead of opening when no number is connected", () => {
    renderButton();
    click();
    onSuccess({ kind: "noAccount" });
    expect(toastError).toHaveBeenCalledWith(WA_STRINGS.chatButton.noAccount);
    expect(push).not.toHaveBeenCalled();
  });
});
