"use client";

import { Mic, Paperclip, Send, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/Textarea";
import { WHATSAPP_TEXT_MAX } from "@/constants/whatsapp";
import { cn } from "@/lib/utils";
import type { WhatsAppMessageRow, WhatsAppQuotedMessage } from "../types";
import { AttachmentPreview, type PendingAttachment } from "./AttachmentPreview";
import { type AttachmentKind, canCaption, kindForFile, validateAttachment } from "./attachments";
import { EmojiPicker } from "./EmojiPicker";
import { quotedPreview } from "./quotedLabel";
import { StickerPicker } from "./StickerPicker";
import type { SendPayload } from "./sendClient";
import { WA_STRINGS } from "./strings";
import { useVoiceRecorder } from "./useVoiceRecorder";
import { VoiceRecorderBar } from "./VoiceRecorderBar";

const MAX_TEXTAREA_PX = 160;

interface ComposerProps {
  conversationId: string;
  replyTo: WhatsAppMessageRow | null;
  onCancelReply: () => void;
  onSend: (payload: SendPayload, quoted: WhatsAppQuotedMessage | null) => void;
  focusOnMount?: boolean;
}

function quotedFrom(message: WhatsAppMessageRow): WhatsAppQuotedMessage {
  return {
    id: message.id,
    waMessageId: message.waMessageId,
    direction: message.direction,
    type: message.type,
    text: message.text,
  };
}

function firstFile(list: FileList | null | undefined): File | null {
  return list?.[0] ?? null;
}

export function Composer({
  conversationId,
  replyTo,
  onCancelReply,
  onSend,
  focusOnMount = false,
}: ComposerProps): React.ReactNode {
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const area = useRef<HTMLTextAreaElement | null>(null);
  const mediaInput = useRef<HTMLInputElement | null>(null);
  const gifInput = useRef<HTMLInputElement | null>(null);
  const documentInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusOnMount) area.current?.focus();
  }, [focusOnMount]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the box must resize whenever the controlled text changes
  useLayoutEffect(() => {
    const el = area.current;
    if (el === null) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_PX)}px`;
  }, [text]);

  const dispatch = useCallback(
    (payload: Omit<SendPayload, "conversationId" | "quotedMessageId">) => {
      onSend(
        { ...payload, conversationId, quotedMessageId: replyTo?.id ?? null },
        replyTo === null ? null : quotedFrom(replyTo),
      );
      onCancelReply();
    },
    [conversationId, replyTo, onSend, onCancelReply],
  );

  const recorder = useVoiceRecorder(
    useCallback((file: File) => dispatch({ kind: "voice", text: null, file }), [dispatch]),
  );

  function attach(file: File | null, forceKind?: AttachmentKind): void {
    if (file === null) return;
    const kind = forceKind ?? kindForFile(file);
    const problem = validateAttachment(file, kind);
    if (problem !== null) {
      setError(problem);
      return;
    }
    setError(null);
    setAttachment({ file, kind });
    area.current?.focus();
  }

  function submit(): void {
    const trimmed = text.trim();
    if (trimmed.length > WHATSAPP_TEXT_MAX) {
      setError(WA_STRINGS.textTooLong(WHATSAPP_TEXT_MAX));
      return;
    }
    if (attachment !== null) {
      dispatch({
        kind: attachment.kind,
        text: canCaption(attachment.kind) && trimmed !== "" ? trimmed : null,
        file: attachment.file,
      });
    } else if (trimmed !== "") {
      dispatch({ kind: "text", text: trimmed, file: null });
    } else return;
    setText("");
    setAttachment(null);
    setError(null);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }

  function onPaste(event: React.ClipboardEvent): void {
    const file = [...event.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (file === undefined) return;
    event.preventDefault();
    attach(file);
  }

  function insertEmoji(emoji: string): void {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(`${text.slice(0, start)}${emoji}${text.slice(end)}`);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  const hasContent = text.trim() !== "" || attachment !== null;
  const recording = recorder.phase === "recording";

  return (
    <section
      aria-label={WA_STRINGS.composerLabel}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        attach(firstFile(event.dataTransfer.files));
      }}
      className={cn(
        "relative shrink-0 border-t bg-card",
        dragging && "ring-2 ring-inset ring-ring",
      )}
    >
      {dragging && (
        <p className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-card/90 text-sm font-medium">
          {WA_STRINGS.dropToAttach}
        </p>
      )}
      {replyTo !== null && (
        <div className="flex items-start gap-2 border-b bg-muted/40 px-3 py-2 text-xs">
          <div className="min-w-0 flex-1 border-l-4 border-primary/60 pl-2">
            <p className="font-semibold">{WA_STRINGS.replyingTo}</p>
            <p className="line-clamp-2 break-words text-muted-foreground">
              {quotedPreview(replyTo)}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 shrink-0 px-0"
            aria-label={WA_STRINGS.cancelReply}
            onClick={onCancelReply}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
      )}
      {attachment !== null && (
        <AttachmentPreview attachment={attachment} onRemove={() => setAttachment(null)} />
      )}
      {recording ? (
        <VoiceRecorderBar
          seconds={recorder.seconds}
          onCancel={recorder.cancel}
          onSend={recorder.stop}
        />
      ) : (
        <div className="flex items-end gap-1 p-2">
          <EmojiPicker onPick={insertEmoji} />
          <StickerPicker
            conversationId={conversationId}
            onUpload={(file) => dispatch({ kind: "sticker", text: null, file })}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-9 w-9 shrink-0 px-0"
                aria-label={WA_STRINGS.attach}
                title={WA_STRINGS.attach}
              >
                <Paperclip aria-hidden="true" className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              <DropdownMenuItem onSelect={() => mediaInput.current?.click()}>
                {WA_STRINGS.attachImageVideo}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => gifInput.current?.click()}>
                {WA_STRINGS.attachGif}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => documentInput.current?.click()}>
                {WA_STRINGS.attachDocument}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={mediaInput}
            type="file"
            accept="image/*,video/*"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden"
            onChange={(event) => {
              attach(firstFile(event.target.files));
              event.target.value = "";
            }}
          />
          <input
            ref={gifInput}
            type="file"
            accept="image/gif"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden"
            onChange={(event) => {
              attach(firstFile(event.target.files), "gif");
              event.target.value = "";
            }}
          />
          <input
            ref={documentInput}
            type="file"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden"
            onChange={(event) => {
              attach(firstFile(event.target.files), "document");
              event.target.value = "";
            }}
          />
          <Textarea
            ref={area}
            rows={1}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            aria-label={WA_STRINGS.composerLabel}
            placeholder={
              attachment !== null && canCaption(attachment.kind)
                ? WA_STRINGS.captionPlaceholder
                : WA_STRINGS.composerPlaceholder
            }
            className="max-h-40 min-h-9 flex-1 resize-none py-1.5"
          />
          {hasContent || !recorder.supported ? (
            <Button
              size="sm"
              className="h-9 shrink-0"
              disabled={!hasContent}
              onClick={submit}
              aria-label={WA_STRINGS.send}
            >
              <Send aria-hidden="true" className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">{WA_STRINGS.send}</span>
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 w-9 shrink-0 px-0"
              aria-label={WA_STRINGS.recordVoice}
              title={WA_STRINGS.recordVoice}
              onClick={() => void recorder.start()}
            >
              <Mic aria-hidden="true" className="h-5 w-5" />
            </Button>
          )}
        </div>
      )}
      {(error ?? recorder.error) !== null && (
        <p role="alert" className="px-3 pb-2 text-xs text-destructive">
          {error ?? recorder.error}
        </p>
      )}
    </section>
  );
}
