"use client";

import { skipToken } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc-client";
import type { WhatsAppDealConversation } from "../types";
import { useWhatsAppAccess } from "./WhatsAppAccessProvider";

const NONE: WhatsAppDealConversation[] = [];

export function useDealWhatsAppConversations(dealId: string): {
  enabled: boolean;
  conversations: WhatsAppDealConversation[];
  status: "pending" | "error" | "success";
} {
  const { enabled } = useWhatsAppAccess();
  const query = trpc.whatsapp.dealConversations.useQuery(enabled ? { dealId } : skipToken);
  return { enabled, conversations: query.data ?? NONE, status: query.status };
}
