"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/Collapsible";
import { MASK_CLASS } from "@/features/observability/replayMasking";
import { cn } from "@/lib/utils";
import type { WhatsAppDealConversation } from "../types";
import { ConversationPane } from "./ConversationPane";
import { contactLabel, formatPhone, formatRelativeMinutes } from "./format";
import { previewText } from "./preview";
import { waConversationHref } from "./routes";
import { WA_STRINGS } from "./strings";

const S = WA_STRINGS.dealCard;

export function DealWhatsAppCard({
  conversation,
}: {
  conversation: WhatsAppDealConversation;
}): React.ReactNode {
  const [expanded, setExpanded] = useState(false);
  const name = contactLabel(conversation);
  const phone = formatPhone(conversation.contactPhone);
  return (
    <Collapsible open={expanded} onOpenChange={setExpanded} asChild>
      <article
        aria-label={S.ariaConversation(name)}
        className="rounded-md border border-border bg-card"
      >
        <div className="flex items-start justify-between gap-2 p-3">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className={cn("truncate text-sm font-semibold text-foreground", MASK_CLASS)}>
                {name}
              </h3>
              {phone !== "" && phone !== name && (
                <span className={cn("truncate text-xs text-muted-foreground", MASK_CLASS)}>
                  {phone}
                </span>
              )}
              {conversation.unreadCount > 0 && (
                <Badge variant="default">{WA_STRINGS.unreadCount(conversation.unreadCount)}</Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {conversation.lastMessageAt !== null && (
                <>
                  <span className="tabular-nums">
                    {formatRelativeMinutes(conversation.lastMessageAt)}
                  </span>
                  {" · "}
                </>
              )}
              <span>{S.viaAccount(conversation.accountDisplayName)}</span>
              {" · "}
              <span>{S.messageCount(conversation.messageCount)}</span>
              {" · "}
              <Link
                href={waConversationHref(
                  conversation.accountId,
                  conversation.id,
                  conversation.archived ? "archived" : "inbox",
                )}
                className="font-medium text-foreground underline-offset-2 hover:underline"
              >
                {S.openInInbox}
              </Link>
            </p>
            {!expanded && (
              <p className={cn("mt-1 truncate text-xs text-muted-foreground", MASK_CLASS)}>
                {previewText(conversation.lastMessagePreview, WA_STRINGS.noPreview)}
              </p>
            )}
          </div>
          <CollapsibleTrigger
            aria-label={expanded ? S.hide : S.show}
            className="shrink-0 rounded p-1 text-muted-foreground transition-transform hover:bg-accent active:scale-[0.96]"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent className="border-t border-border">
          <div className={cn("flex min-h-0 flex-col", MASK_CLASS)}>
            <ConversationPane conversationId={conversation.id} compact autoMarkRead={false} />
          </div>
        </CollapsibleContent>
      </article>
    </Collapsible>
  );
}
