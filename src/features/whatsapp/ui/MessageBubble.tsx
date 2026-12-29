"use client";

import { Ban, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { type ChangeActor, canDeleteMessage, canEditMessage } from "../messageLimits";
import type { WhatsAppMessageRow } from "../types";
import { REACTION_EMOJIS } from "./emojiData";
import { formatClock } from "./format";
import { MessageContent } from "./MessageContent";
import { MessageStatusIcon } from "./MessageStatus";
import { quotedPreview } from "./quotedLabel";
import { WA_STRINGS } from "./strings";

export interface LocalSendState {
  failed: boolean;
  onRetry: () => void;
  onDiscard: () => void;
}

export interface MessageChangeHandlers {
  actor: ChangeActor;
  onEdit: (message: WhatsAppMessageRow) => void;
  onDelete: (message: WhatsAppMessageRow) => void;
}

interface MessageBubbleProps {
  message: WhatsAppMessageRow;
  zone: string | null;
  canReply: boolean;
  local: LocalSendState | null;
  onReply: (message: WhatsAppMessageRow) => void;
  onReact: (message: WhatsAppMessageRow, emoji: string) => void;
  onCopy: (message: WhatsAppMessageRow) => void;
  changes?: MessageChangeHandlers;
  onFavorite?: (message: WhatsAppMessageRow) => void;
  onJumpTo: (waMessageId: string) => void;
}

function ownReaction(message: WhatsAppMessageRow): string | null {
  return message.reactions.find((r) => r.direction === "outbound")?.emoji ?? null;
}

function Reactions({ message }: { message: WhatsAppMessageRow }): React.ReactNode {
  if (message.reactions.length === 0) return null;
  return (
    <ul
      aria-label="Reações"
      className={cn(
        "-mt-2 flex gap-1",
        message.direction === "outbound" ? "justify-end pr-2" : "pl-2",
      )}
    >
      {message.reactions.map((reaction) => (
        <li
          key={`${reaction.direction}-${reaction.emoji}`}
          className="rounded-full border bg-card px-1.5 py-0.5 text-sm leading-none shadow-sm"
        >
          {reaction.emoji}
        </li>
      ))}
    </ul>
  );
}

function Quoted({
  message,
  onJumpTo,
}: {
  message: WhatsAppMessageRow;
  onJumpTo: (waMessageId: string) => void;
}): React.ReactNode {
  const quoted = message.quoted;
  if (quoted === null) return null;
  return (
    <button
      type="button"
      onClick={() => onJumpTo(quoted.waMessageId)}
      aria-label={WA_STRINGS.quotedMessage}
      className="mb-1.5 block w-full rounded border-l-4 border-primary/60 bg-background/50 px-2 py-1 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="block font-semibold">
        {quoted.direction === "outbound" ? WA_STRINGS.you : WA_STRINGS.contact}
      </span>
      <span className="line-clamp-2 break-words opacity-80">{quotedPreview(quoted)}</span>
    </button>
  );
}

function ChangeItems({
  message,
  changes,
  now,
}: {
  message: WhatsAppMessageRow;
  changes: MessageChangeHandlers;
  now: number;
}): React.ReactNode {
  return (
    <>
      {canEditMessage(message, changes.actor, now) && (
        <DropdownMenuItem onSelect={() => changes.onEdit(message)}>
          {WA_STRINGS.edit}
        </DropdownMenuItem>
      )}
      {canDeleteMessage(message, changes.actor, now) && (
        <DropdownMenuItem onSelect={() => changes.onDelete(message)} className="text-destructive">
          {WA_STRINGS.deleteForAll}
        </DropdownMenuItem>
      )}
    </>
  );
}

function Body({
  message,
  onJumpTo,
}: {
  message: WhatsAppMessageRow;
  onJumpTo: (waMessageId: string) => void;
}): React.ReactNode {
  if (message.deleted)
    return (
      <p className="flex items-center gap-1.5 italic opacity-70">
        <Ban aria-hidden="true" className="h-3.5 w-3.5" />
        {WA_STRINGS.deleted}
      </p>
    );
  return (
    <>
      <Quoted message={message} onJumpTo={onJumpTo} />
      <MessageContent message={message} />
    </>
  );
}

function Actions({
  message,
  canReply,
  onReply,
  onReact,
  onCopy,
  changes,
  onFavorite,
}: Pick<
  MessageBubbleProps,
  "message" | "canReply" | "onReply" | "onReact" | "onCopy" | "changes" | "onFavorite"
>) {
  const [openedAt, setOpenedAt] = useState(0);
  const mine = ownReaction(message);
  const hasText = (message.text ?? "").trim() !== "";
  return (
    <DropdownMenu onOpenChange={() => setOpenedAt(Date.now())}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={WA_STRINGS.menu}
          className="h-7 w-7 shrink-0 self-center px-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
        >
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onFavorite !== undefined && message.type === "sticker" && message.media !== null && (
          <DropdownMenuItem onSelect={() => onFavorite(message)}>
            {message.stickerFavorite === true ? WA_STRINGS.stickerUnsave : WA_STRINGS.stickerSave}
          </DropdownMenuItem>
        )}
        {changes !== undefined && canReply && (
          <ChangeItems message={message} changes={changes} now={openedAt} />
        )}
        {canReply && (
          <>
            {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot live inside a Radix menu */}
            <div role="group" aria-label={WA_STRINGS.react} className="flex gap-0.5 px-1 py-1">
              {REACTION_EMOJIS.map((emoji) => (
                <DropdownMenuItem
                  key={emoji}
                  aria-label={`${WA_STRINGS.react} ${emoji}`}
                  onSelect={() => onReact(message, mine === emoji ? "" : emoji)}
                  className={cn(
                    "h-8 w-8 justify-center p-0 text-lg",
                    mine === emoji && "bg-accent",
                  )}
                >
                  {emoji}
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onReply(message)}>
              {WA_STRINGS.reply}
            </DropdownMenuItem>
          </>
        )}
        {hasText && (
          <DropdownMenuItem onSelect={() => onCopy(message)}>{WA_STRINGS.copy}</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MessageBubble(props: MessageBubbleProps): React.ReactNode {
  const { message, zone, local, onJumpTo } = props;
  const outbound = message.direction === "outbound";
  const isSticker = message.type === "sticker" && !message.deleted;
  const failed = message.status === "failed";
  const actionable = local === null && message.type !== "reaction" && !message.deleted;
  return (
    <li
      data-wa-id={message.waMessageId}
      className={cn(
        "group flex max-w-[85%] flex-col",
        outbound ? "items-end self-end" : "items-start self-start",
      )}
    >
      <div className={cn("flex items-start gap-1", outbound && "flex-row-reverse")}>
        <div
          className={cn(
            "min-w-0 rounded-lg px-3 py-2 text-sm",
            isSticker && "bg-transparent px-0 py-0",
            !isSticker &&
              (outbound
                ? "bg-primary text-primary-foreground"
                : "wa-bubble-in text-foreground shadow-sm"),
            failed && "ring-1 ring-destructive",
          )}
        >
          <Body message={message} onJumpTo={onJumpTo} />
          <p
            className={cn(
              "mt-1 flex items-center justify-end gap-1.5 text-[11px] tabular-nums opacity-80",
              isSticker && "text-muted-foreground",
            )}
          >
            {outbound && message.sentByName !== null && (
              <span className="max-w-32 truncate">{message.sentByName}</span>
            )}
            {message.editedAt !== null && <span>{WA_STRINGS.edited}</span>}
            <time dateTime={message.sentAt}>
              {zone === null ? "" : formatClock(message.sentAt, zone)}
            </time>
            {outbound && <MessageStatusIcon status={message.status} />}
          </p>
        </div>
        {actionable && (
          <Actions
            message={message}
            canReply={props.canReply}
            onReply={props.onReply}
            onReact={props.onReact}
            onCopy={props.onCopy}
            changes={props.changes}
            onFavorite={props.onFavorite}
          />
        )}
      </div>
      <Reactions message={message} />
      {failed && (
        <div
          role="alert"
          className="mt-1 flex flex-wrap items-center justify-end gap-2 text-xs text-destructive"
        >
          <span>{message.error ?? WA_STRINGS.sendFailed}</span>
          {local !== null && (
            <>
              <button type="button" onClick={local.onRetry} className="font-semibold underline">
                {WA_STRINGS.retrySend}
              </button>
              <button type="button" onClick={local.onDiscard} className="underline">
                {WA_STRINGS.discardSend}
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
