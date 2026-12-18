"use client";

import type { WhatsAppConversationDetail } from "../types";
import { ConversationPane } from "./ConversationPane";

export function WhatsAppConversationClient({
  conversationId,
  initialData,
}: {
  conversationId: string;
  initialData: WhatsAppConversationDetail;
}): React.ReactNode {
  return (
    <ConversationPane
      key={conversationId}
      conversationId={conversationId}
      initialData={initialData}
    />
  );
}
