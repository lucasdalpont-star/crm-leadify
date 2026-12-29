// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WsFrame } from "@/features/realtime/wsMultiplexer";

const announce = vi.hoisted(() => vi.fn());
const handlers = vi.hoisted(() => [] as Array<(frame: unknown) => void>);

vi.mock("./useEmailOpenAlert", () => ({ useEmailOpenAlert: () => announce }));
vi.mock("@/features/realtime/useRealtimeChannel", () => ({
  useRealtimeChannel: (_channel: string, onFrame: (frame: unknown) => void) => {
    handlers.push(onFrame);
  },
}));
vi.mock("@/lib/trpc-client", () => ({
  trpc: {
    useUtils: () => ({
      notifications: {
        feed: { invalidate: () => undefined },
        unreadCount: { invalidate: () => undefined },
      },
    }),
  },
}));

import { useNotificationStream } from "./useNotificationStream";

function send(frame: WsFrame): void {
  renderHook(() => useNotificationStream("u1"));
  handlers.at(-1)?.(frame);
}

const event = (kind: string): WsFrame => ({
  kind: "event",
  event: { seq: 1, type: "notification", data: { kind, notificationId: "n1" } },
});

afterEach(() => {
  cleanup();
  announce.mockClear();
});

describe("useNotificationStream", () => {
  it("announces a live e-mail open", () => {
    send(event("email_open"));

    expect(announce).toHaveBeenCalledWith("n1");
  });

  it("stays quiet on other notices and on reconnection", () => {
    send(event("email_click"));
    send({ kind: "reconnect" });
    send({ kind: "resync" });

    expect(announce).not.toHaveBeenCalled();
  });
});
