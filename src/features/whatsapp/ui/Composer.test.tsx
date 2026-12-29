// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "./Composer";

vi.mock("./useVoiceRecorder", () => ({
  useVoiceRecorder: () => ({
    phase: "idle",
    seconds: 0,
    error: null,
    supported: true,
    start: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
  }),
}));

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(cleanup);

function setup(replyTo = null as null | Parameters<typeof Composer>[0]["replyTo"]) {
  const onSend = vi.fn();
  render(
    <Composer conversationId="c1" replyTo={replyTo} onCancelReply={vi.fn()} onSend={onSend} />,
  );
  return { onSend, box: screen.getByRole("textbox", { name: "Escrever mensagem" }) };
}

describe("Composer", () => {
  it("sends on Enter and clears the box", async () => {
    const user = userEvent.setup();
    const { onSend, box } = setup();
    await user.type(box, "olá{Enter}");
    expect(onSend).toHaveBeenCalledWith(
      { conversationId: "c1", kind: "text", text: "olá", quotedMessageId: null, file: null },
      null,
    );
    expect(box).toHaveValue("");
  });

  it("keeps the text and adds a line on Shift+Enter", async () => {
    const user = userEvent.setup();
    const { onSend, box } = setup();
    await user.type(box, "a{Shift>}{Enter}{/Shift}b");
    expect(onSend).not.toHaveBeenCalled();
    expect(box).toHaveValue("a\nb");
  });

  it("does not send an empty message", async () => {
    const user = userEvent.setup();
    const { onSend, box } = setup();
    await user.type(box, "   {Enter}");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("shows the voice button when there is nothing to send", () => {
    setup();
    expect(screen.getByRole("button", { name: "Gravar mensagem de voz" })).toBeInTheDocument();
  });

  it("sends a pasted image with its caption", async () => {
    const user = userEvent.setup();
    const { onSend, box } = setup();
    const file = new File(["img"], "print.png", { type: "image/png" });
    fireEvent.paste(box, { clipboardData: { files: [file] } });
    expect(screen.getByRole("region", { name: "Pré-visualização do anexo" })).toBeInTheDocument();
    await user.type(box, "olha isso{Enter}");
    const [payload] = onSend.mock.calls[0] as [Record<string, unknown>];
    expect(payload).toMatchObject({ kind: "image", text: "olha isso" });
    expect(payload.file).toBe(file);
  });

  it("sends a dropped .gif as kind gif", () => {
    const { onSend } = setup();
    const gif = new File(["gif"], "festa.gif", { type: "image/gif" });
    const area = screen.getByRole("region", { name: "Escrever mensagem" });
    fireEvent.drop(area, { dataTransfer: { files: [gif], types: ["Files"] } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSend.mock.calls[0]?.[0]).toMatchObject({ kind: "gif", file: gif });
  });

  it("refuses files above the backend limit with a clear message", () => {
    const { onSend } = setup();
    const big = new File(["x"], "enorme.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 17 * 1024 * 1024 });
    const area = screen.getByRole("region", { name: "Escrever mensagem" });
    fireEvent.drop(area, { dataTransfer: { files: [big], types: ["Files"] } });
    expect(screen.getByRole("alert")).toHaveTextContent("limite de 16 MB");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("quotes the message being replied to", async () => {
    const user = userEvent.setup();
    const { onSend, box } = setup({
      id: "m7",
      waMessageId: "w7",
      direction: "inbound",
      type: "text",
      text: "pergunta",
      media: null,
      mediaFailed: false,
      latitude: null,
      longitude: null,
      quoted: null,
      reactions: [],
      status: "delivered",
      error: null,
      sentAt: "2026-12-18T12:00:00Z",
      sentByUserId: null,
      sentByName: null,
      editedAt: null,
      deleted: false,
    });
    expect(screen.getByText("pergunta")).toBeInTheDocument();
    await user.type(box, "resposta{Enter}");
    expect(onSend.mock.calls[0]?.[0]).toMatchObject({ quotedMessageId: "m7" });
  });
});
