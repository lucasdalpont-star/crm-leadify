"use client";

import {
  FileText,
  Film,
  Image as ImageIcon,
  type LucideIcon,
  MapPin,
  Mic,
  Music,
  Smile,
  User,
  Video,
} from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import type { WhatsAppConversationRow, WhatsAppListView, WhatsAppMessageType } from "../types";
import { contactLabel, formatListTime } from "./format";
import { previewText, previewType } from "./preview";
import { waConversationHref } from "./routes";
import { WA_STRINGS } from "./strings";

const TYPE_ICONS: Partial<Record<WhatsAppMessageType, LucideIcon>> = {
  image: ImageIcon,
  video: Video,
  gif: Film,
  audio: Music,
  voice: Mic,
  document: FileText,
  sticker: Smile,
  location: MapPin,
  contact: User,
};

export function ConversationRow({
  conversation,
  view,
  active,
  zone,
  accountName,
}: {
  conversation: WhatsAppConversationRow;
  view: WhatsAppListView;
  active: boolean;
  zone: string | null;
  accountName: string | null;
}): React.ReactNode {
  const name = contactLabel(conversation);
  const type = previewType(conversation.lastMessagePreview);
  const Icon = type === null ? undefined : TYPE_ICONS[type];
  const unread = conversation.unreadCount;
  return (
    <li className="[content-visibility:auto] [contain-intrinsic-size:auto_72px]">
      <Link
        href={waConversationHref(conversation.accountId, conversation.id, view)}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-w-0 items-start gap-3 px-3 py-2.5 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          active && "bg-accent",
        )}
      >
        <Avatar name={name} src={conversation.contactAvatarUrl} className="h-10 w-10" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("truncate text-sm", unread > 0 ? "font-semibold" : "font-medium")}>
              {name}
            </span>
            <time
              dateTime={conversation.lastMessageAt ?? undefined}
              className={cn(
                "shrink-0 text-xs tabular-nums",
                unread > 0 ? "font-semibold text-primary" : "text-muted-foreground",
              )}
            >
              {zone === null ? "" : formatListTime(conversation.lastMessageAt, zone)}
            </time>
          </span>
          <span className="mt-0.5 flex items-center gap-1.5">
            {Icon !== undefined && (
              <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              {previewText(conversation.lastMessagePreview, WA_STRINGS.noPreview)}
            </span>
            {unread > 0 && (
              <span
                role="status"
                aria-label={WA_STRINGS.unreadCount(unread)}
                className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground"
              >
                {unread}
              </span>
            )}
          </span>
          {(conversation.personName !== null ||
            conversation.dealTitle !== null ||
            accountName !== null ||
            conversation.assignedUserName !== null) && (
            <span className="mt-1 flex flex-wrap items-center gap-1">
              {accountName !== null && <Badge variant="outline">{accountName}</Badge>}
              {conversation.personName !== null && (
                <Badge variant="secondary" className="max-w-40 truncate">
                  {conversation.personName}
                </Badge>
              )}
              {conversation.dealTitle !== null && (
                <Badge variant="success" className="max-w-40 truncate">
                  {conversation.dealTitle}
                </Badge>
              )}
              {conversation.assignedUserName !== null && (
                <Badge variant="outline" className="max-w-32 truncate">
                  {conversation.assignedUserName}
                </Badge>
              )}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
