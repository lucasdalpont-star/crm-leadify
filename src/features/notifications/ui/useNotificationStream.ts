"use client";

import { useCallback } from "react";
import { wsChannel } from "@/constants/wsChannels";
import { useRealtimeChannel } from "@/features/realtime/useRealtimeChannel";
import type { WsFrame } from "@/features/realtime/wsMultiplexer";
import { trpc } from "@/lib/trpc-client";
import { useEmailOpenAlert } from "./useEmailOpenAlert";

function openedNotificationId(data: unknown): string | null {
  const { kind, notificationId } = (data ?? {}) as { kind?: unknown; notificationId?: unknown };
  return kind === "email_open" && typeof notificationId === "string" ? notificationId : null;
}

export function useNotificationStream(userId: string): void {
  const utils = trpc.useUtils();
  const announceOpen = useEmailOpenAlert();

  const onFrame = useCallback(
    (frame: WsFrame) => {
      const isNotification = frame.kind === "event" && frame.event?.type === "notification";
      if (frame.kind === "reconnect" || frame.kind === "resync" || isNotification) {
        void utils.notifications.feed.invalidate();
        void utils.notifications.unreadCount.invalidate();
      }
      const openedId = isNotification ? openedNotificationId(frame.event?.data) : null;
      if (openedId !== null) void announceOpen(openedId);
    },
    [utils, announceOpen],
  );

  useRealtimeChannel(wsChannel.user(userId), onFrame);
}
