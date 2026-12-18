"use client";

import { skipToken } from "@tanstack/react-query";
import Link from "next/link";
import { trpc } from "@/lib/trpc-client";
import { contactLabel, formatRelativeMinutes } from "./format";
import { previewText } from "./preview";
import { waConversationHref } from "./routes";
import { WA_STRINGS } from "./strings";
import { useWhatsAppAccess } from "./WhatsAppAccessProvider";

export function PersonWhatsAppBlock({ personId }: { personId: string }): React.ReactNode {
  const { enabled } = useWhatsAppAccess();
  const query = trpc.whatsapp.personConversations.useQuery(enabled ? { personId } : skipToken);
  if (!enabled || query.data === undefined || query.data.length === 0) return null;
  return (
    <section aria-label={WA_STRINGS.personBlock.heading} className="space-y-2">
      <h2 className="text-sm font-semibold">{WA_STRINGS.personBlock.heading}</h2>
      <ul className="space-y-2">
        {query.data.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-md border bg-card p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {contactLabel(c)}
                <span className="font-normal text-muted-foreground">
                  {" · "}
                  {WA_STRINGS.dealCard.viaAccount(c.accountDisplayName)}
                </span>
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {c.lastMessageAt !== null && `${formatRelativeMinutes(c.lastMessageAt)} · `}
                {previewText(c.lastMessagePreview, WA_STRINGS.noPreview)}
              </p>
            </div>
            <Link
              href={waConversationHref(c.accountId, c.id, c.archived ? "archived" : "inbox")}
              className="shrink-0 text-sm font-medium text-primary hover:underline"
            >
              {WA_STRINGS.personBlock.open}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
