// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { WhatsAppMessageRow } from "../types";
import { MessageContent } from "./MessageContent";

afterEach(cleanup);

const base: WhatsAppMessageRow = {
  id: "m1",
  waMessageId: "w1",
  direction: "inbound",
  type: "text",
  text: null,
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
};

const media = (over: Partial<NonNullable<WhatsAppMessageRow["media"]>> = {}) => ({
  url: "/api/whatsapp/media/m1",
  mime: null,
  name: null,
  sizeBytes: null,
  seconds: null,
  ...over,
});

describe("MessageContent stickers", () => {
  it("shows received stickers as pictures and explains the ones a browser cannot draw", () => {
    const sticker = (mime: string) => ({
      ...base,
      type: "sticker" as const,
      media: media({ mime }),
    });
    const { rerender } = render(<MessageContent message={sticker("image/webp")} />);
    expect(screen.getByRole("img", { name: "Figurinha" })).toBeInTheDocument();
    rerender(<MessageContent message={sticker("application/was")} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/não exibe/)).toBeInTheDocument();
  });
});

describe("MessageContent", () => {
  it("renders text with clickable links and keeps line breaks", () => {
    render(<MessageContent message={{ ...base, text: "veja https://exemplo.com\nfim" }} />);
    const link = screen.getByRole("link", { name: "https://exemplo.com" });
    expect(link).toHaveAttribute("href", "https://exemplo.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.closest("p")).toHaveClass("whitespace-pre-wrap");
  });

  it("renders an image that opens full screen and its caption", () => {
    render(
      <MessageContent
        message={{ ...base, type: "image", text: "legenda", media: media({ mime: "image/jpeg" }) }}
      />,
    );
    expect(screen.getByRole("button", { name: /Abrir em tela cheia/ })).toBeInTheDocument();
    expect(screen.getByText("legenda")).toBeInTheDocument();
  });

  it("renders a gif as a muted looping autoplay video", () => {
    const { container } = render(
      <MessageContent message={{ ...base, type: "gif", media: media({ mime: "video/mp4" }) }} />,
    );
    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video?.loop).toBe(true);
    expect(video?.muted).toBe(true);
    expect(video?.autoplay).toBe(true);
    expect(video?.controls).toBe(false);
  });

  it("renders a video with controls", () => {
    const { container } = render(
      <MessageContent message={{ ...base, type: "video", media: media({ mime: "video/mp4" }) }} />,
    );
    expect(container.querySelector("video")?.controls).toBe(true);
  });

  it("renders voice notes with the custom player and speed button", () => {
    render(
      <MessageContent
        message={{ ...base, type: "voice", media: media({ mime: "audio/ogg", seconds: 75 }) }}
      />,
    );
    expect(screen.getByRole("button", { name: "Reproduzir" })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Posição do áudio" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Velocidade 1x" })).toBeInTheDocument();
    expect(screen.getByText("1:15")).toBeInTheDocument();
  });

  it("renders a document card with name, size and download", () => {
    render(
      <MessageContent
        message={{
          ...base,
          type: "document",
          media: media({ name: "proposta.pdf", sizeBytes: 2 * 1024 * 1024 }),
        }}
      />,
    );
    expect(screen.getByText("proposta.pdf")).toBeInTheDocument();
    expect(screen.getByText("2 MB")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Baixar proposta.pdf" })).toHaveAttribute(
      "href",
      "/api/whatsapp/media/m1",
    );
  });

  it("renders a sticker image", () => {
    render(<MessageContent message={{ ...base, type: "sticker", media: media() }} />);
    expect(screen.getByRole("img", { name: "Figurinha" })).toBeInTheDocument();
  });

  it("renders a location card that links to the map", () => {
    render(
      <MessageContent
        message={{
          ...base,
          type: "location",
          latitude: -23.55,
          longitude: -46.63,
          text: "Escritório",
        }}
      />,
    );
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "https://www.google.com/maps?q=-23.55,-46.63",
    );
    expect(screen.getByText("Escritório")).toBeInTheDocument();
  });

  it("renders a contact card", () => {
    render(<MessageContent message={{ ...base, type: "contact", text: "Maria Souza" }} />);
    expect(screen.getByText("Maria Souza")).toBeInTheDocument();
  });

  it("shows a discreet notice for unsupported messages", () => {
    render(<MessageContent message={{ ...base, type: "unsupported" }} />);
    expect(screen.getByText(/Mensagem não suportada/)).toBeInTheDocument();
  });

  it("warns when the media failed to download", () => {
    render(<MessageContent message={{ ...base, type: "image", mediaFailed: true }} />);
    expect(screen.getByText(/Não foi possível baixar este arquivo/)).toBeInTheDocument();
  });

  it("renders nothing for reactions", () => {
    const { container } = render(<MessageContent message={{ ...base, type: "reaction" }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
