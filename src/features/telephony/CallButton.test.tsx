// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ERROR_IDS } from "@/constants/errorIds";

const startCallAction = vi.fn();
const success = vi.fn();
const error = vi.fn();
vi.mock("./actions", () => ({ startCallAction }));
vi.mock("sonner", () => ({ toast: { success, error } }));
vi.mock("@/utils/csrfCookie", () => ({ readCsrfToken: () => "csrf" }));

const { CallButton } = await import("./CallButton");
const { TelephonyProvider } = await import("./TelephonyProvider");

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const button = (connected: boolean, onRow = vi.fn()) =>
  render(
    <TelephonyProvider connected={connected}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: test row */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: test row */}
      <div onClick={onRow}>
        <CallButton personId="p1" dealId="d1" phone="(11) 98765-4321" />
      </div>
    </TelephonyProvider>,
  );

describe("CallButton", () => {
  it("renders nothing without a connected account", () => {
    button(false);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("calls once even when clicked twice, without opening the row", async () => {
    let release: (v: unknown) => void = () => undefined;
    startCallAction.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const onRow = vi.fn();
    button(true, onRow);
    const call = screen.getByRole("button", { name: "Ligar para (11) 98765-4321" });
    fireEvent.click(call);
    fireEvent.click(call);
    expect(startCallAction).toHaveBeenCalledTimes(1);
    expect(startCallAction).toHaveBeenCalledWith(
      { personId: "p1", dealId: "d1", phone: "(11) 98765-4321" },
      "csrf",
    );
    expect(onRow).not.toHaveBeenCalled();
    expect(call).toBeDisabled();
    release({ ok: true });
    await waitFor(() => expect(call).toBeEnabled());
    expect(success).toHaveBeenCalled();
  });

  it("explains a disconnected webphone in Portuguese", async () => {
    startCallAction.mockResolvedValue({
      ok: false,
      error: { id: ERROR_IDS.TEL_WEBPHONE_OFFLINE },
    });
    button(true);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining("Webphone")));
  });

  it("does not suggest the call failed when the server never answers", async () => {
    startCallAction.mockRejectedValue(new Error("network"));
    button(true);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining("confira")));
  });
});
