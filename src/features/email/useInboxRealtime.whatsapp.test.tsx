// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { WsFrame } from "@/features/realtime/wsMultiplexer";

const state = vi.hoisted(() => ({
  onFrame: null as ((frame: WsFrame) => void) | null,
  calls: [] as string[],
}));

vi.mock("@/features/realtime/useRealtimeChannel", () => ({
  useRealtimeChannel: (_channel: string, onFrame: (frame: WsFrame) => void) => {
    state.onFrame = onFrame;
  },
}));

const spy = (name: string) => ({ invalidate: () => state.calls.push(name) });
vi.mock("@/lib/trpc-client", () => ({
  trpc: {
    useUtils: () => ({
      email: { ...spy("email"), thread: { get: spy("email.thread.get") } },
      xDms: spy("xDms"),
      whatsapp: {
        ...spy("whatsapp"),
        list: spy("whatsapp.list"),
        conversation: spy("whatsapp.conversation"),
        unreadCount: spy("whatsapp.unreadCount"),
        accounts: spy("whatsapp.accounts"),
        adminAccounts: spy("whatsapp.adminAccounts"),
        accountStatus: spy("whatsapp.accountStatus"),
        dealConversations: spy("whatsapp.dealConversations"),
        dealMessages: spy("whatsapp.dealMessages"),
        personConversations: spy("whatsapp.personConversations"),
      },
    }),
  },
}));

import { useInboxRealtime } from "./useInboxRealtime";

const emit = (event: unknown): void =>
  state.onFrame?.({ kind: "event", event } as unknown as WsFrame);

beforeEach(() => {
  state.calls = [];
  renderHook(() => useInboxRealtime({ selfActorId: "actor" }));
});

it("invalidates the conversation reads on whatsapp_conversation_updated", () => {
  emit({ type: "whatsapp_conversation_updated", data: { conversationId: "c1", accountId: "a1" } });
  expect(state.calls).toEqual([
    "whatsapp.list",
    "whatsapp.conversation",
    "whatsapp.unreadCount",
    "whatsapp.accounts",
    "whatsapp.dealConversations",
    "whatsapp.dealMessages",
    "whatsapp.personConversations",
  ]);
});

it("invalidates account reads on whatsapp_account_updated", () => {
  emit({ type: "whatsapp_account_updated", data: { accountId: "a1" } });
  expect(state.calls).toEqual([
    "whatsapp.accounts",
    "whatsapp.adminAccounts",
    "whatsapp.accountStatus",
    "whatsapp.unreadCount",
  ]);
});

it("refreshes every whatsapp read after a reconnect", () => {
  state.onFrame?.({ kind: "reconnect" });
  expect(state.calls).toContain("whatsapp");
});
