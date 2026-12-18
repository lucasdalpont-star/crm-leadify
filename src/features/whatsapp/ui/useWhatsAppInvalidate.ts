"use client";

import { useCallback } from "react";
import { trpc } from "@/lib/trpc-client";

export function useWhatsAppInvalidate(): () => Promise<void> {
  const utils = trpc.useUtils();
  return useCallback(async () => {
    await Promise.all([
      utils.whatsapp.list.invalidate(),
      utils.whatsapp.conversation.invalidate(),
      utils.whatsapp.unreadCount.invalidate(),
      utils.whatsapp.accounts.invalidate(),
      utils.whatsapp.dealConversations.invalidate(),
      utils.whatsapp.dealMessages.invalidate(),
      utils.whatsapp.personConversations.invalidate(),
    ]);
  }, [utils]);
}
