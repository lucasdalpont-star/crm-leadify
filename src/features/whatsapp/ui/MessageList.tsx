"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { WhatsAppMessageRow } from "../types";
import { groupMessagesByDay } from "./format";
import { type LocalSendState, MessageBubble, type MessageChangeHandlers } from "./MessageBubble";
import { WA_STRINGS } from "./strings";

const STICK_THRESHOLD_PX = 96;
const JUMP_FLASH_MS = 1200;

interface MessageListProps {
  messages: WhatsAppMessageRow[];
  zone: string | null;
  canReply: boolean;
  locals: ReadonlyMap<string, LocalSendState>;
  canLoadOlder: boolean;
  loadingOlder: boolean;
  olderFailed: boolean;
  onLoadOlder: () => void;
  onReply: (message: WhatsAppMessageRow) => void;
  onReact: (message: WhatsAppMessageRow, emoji: string) => void;
  onCopy: (message: WhatsAppMessageRow) => void;
  changes?: MessageChangeHandlers;
  onFavorite?: (message: WhatsAppMessageRow) => void;
  className?: string;
}

export function MessageList(props: MessageListProps): React.ReactNode {
  const { messages, zone, locals, canLoadOlder, loadingOlder, olderFailed, onLoadOlder } = props;
  const scroller = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  const previous = useRef<{ first: string | null; last: string | null; height: number }>({
    first: null,
    last: null,
    height: 0,
  });
  const groups = useMemo(
    () => (zone === null ? [] : groupMessagesByDay(messages, zone)),
    [messages, zone],
  );
  const firstId = messages[0]?.id ?? null;
  const lastId = messages.at(-1)?.id ?? null;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null) return;
    const before = previous.current;
    const prepended = before.first !== null && firstId !== before.first && lastId === before.last;
    if (prepended) el.scrollTop += el.scrollHeight - before.height;
    else if (stick.current || before.first === null) el.scrollTop = el.scrollHeight;
    previous.current = { first: firstId, last: lastId, height: el.scrollHeight };
  }, [firstId, lastId]);

  function onScroll(): void {
    const el = scroller.current;
    if (el === null) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX;
    previous.current.height = el.scrollHeight;
  }

  function jumpTo(waMessageId: string): void {
    const target = scroller.current?.querySelector<HTMLElement>(
      `[data-wa-id="${CSS.escape(waMessageId)}"]`,
    );
    if (target === null || target === undefined) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.classList.add("bg-accent/60");
    setTimeout(() => target.classList.remove("bg-accent/60"), JUMP_FLASH_MS);
  }

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      className={cn(
        "wa-wallpaper min-h-0 flex-1 overflow-y-auto overscroll-contain",
        props.className,
      )}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-1 p-3">
        {canLoadOlder && (
          <div className="flex justify-center pb-2">
            <Button variant="outline" size="sm" disabled={loadingOlder} onClick={onLoadOlder}>
              {loadingOlder ? WA_STRINGS.loadingOlder : WA_STRINGS.loadOlder}
            </Button>
          </div>
        )}
        {olderFailed && (
          <p role="alert" className="text-center text-xs text-destructive">
            {WA_STRINGS.messageLoadFailed}
          </p>
        )}
        {messages.length === 0 && (
          <p className="mx-auto my-8 rounded-full bg-card/95 px-4 py-1 text-center text-sm text-muted-foreground shadow-sm">
            {WA_STRINGS.noMessages}
          </p>
        )}
        <ol aria-label={WA_STRINGS.messages} className="flex flex-col gap-1">
          {groups.map((group) => (
            <li key={group.key} className="flex flex-col gap-1.5">
              <p className="sticky top-1 z-10 mx-auto my-2 rounded-full bg-card/95 px-3 py-0.5 text-xs text-muted-foreground shadow-sm">
                {group.label}
              </p>
              <ol className="flex flex-col gap-1.5">
                {group.messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    zone={zone}
                    canReply={props.canReply}
                    local={locals.get(message.id) ?? null}
                    onReply={props.onReply}
                    onReact={props.onReact}
                    onCopy={props.onCopy}
                    changes={props.changes}
                    onFavorite={props.onFavorite}
                    onJumpTo={jumpTo}
                  />
                ))}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
