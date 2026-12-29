"use client";

import { useSearchParams } from "next/navigation";
import type { WhatsAppConversationDetail } from "../types";
import { ConversationPane } from "./ConversationPane";
import { WA_COMPOSE_PARAM } from "./routes";

export function WhatsAppConversationClient({
  conversationId,
  initialData,
}: {
  conversationId: string;
  initialData: WhatsAppConversationDetail;
}): React.ReactNode {
  const searchParams = useSearchParams();
  return (
    <ConversationPane
      key={conversationId}
      conversationId={conversationId}
      initialData={initialData}
      focusComposer={searchParams?.has(WA_COMPOSE_PARAM) === true}
    />
  );
}
