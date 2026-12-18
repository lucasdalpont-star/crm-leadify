// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QrPanel } from "./QrPanel";

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("shows the how-to steps and a loading message before the QR code arrives", () => {
  render(<QrPanel base64={null} pairingCode={null} loading failed={false} onRefresh={vi.fn()} />);
  expect(screen.getByText(/Aparelhos conectados/)).toBeInTheDocument();
  expect(screen.getByText("Gerando o QR code...")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Gerar outro QR code" })).toBeDisabled();
});

it("renders the QR image and counts down until it expires", () => {
  render(
    <QrPanel
      base64="AAAA"
      pairingCode="ABCD-1234"
      loading={false}
      failed={false}
      onRefresh={vi.fn()}
    />,
  );
  expect(screen.getByAltText("QR code para conectar o WhatsApp")).toHaveAttribute(
    "src",
    "data:image/png;base64,AAAA",
  );
  expect(screen.getByRole("timer")).toHaveTextContent("120s");
  expect(screen.getByText("ABCD-1234")).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(121_000);
  });
  expect(screen.getByRole("timer")).toHaveTextContent("O QR code expirou.");
});

it("asks for another QR code on demand", async () => {
  const onRefresh = vi.fn();
  render(
    <QrPanel
      base64="AAAA"
      pairingCode={null}
      loading={false}
      failed={false}
      onRefresh={onRefresh}
    />,
  );
  await userEvent
    .setup({ advanceTimers: vi.advanceTimersByTime })
    .click(screen.getByRole("button", { name: "Gerar outro QR code" }));
  expect(onRefresh).toHaveBeenCalledOnce();
});
