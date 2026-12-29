"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/Textarea";
import { WHATSAPP_TEXT_MAX } from "@/constants/whatsapp";
import { trpc } from "@/lib/trpc-client";
import type { ChangeActor } from "../messageLimits";
import type { WhatsAppMessageRow } from "../types";
import type { MessageChangeHandlers } from "./MessageBubble";
import { WA_STRINGS } from "./strings";

type Pending = { kind: "edit" | "delete"; message: WhatsAppMessageRow } | null;

export function useMessageChanges(
  actor: ChangeActor,
  refresh: () => Promise<unknown>,
): {
  handlers: MessageChangeHandlers;
  patch: (message: WhatsAppMessageRow) => WhatsAppMessageRow;
  dialogs: React.ReactNode;
} {
  const [pending, setPending] = useState<Pending>(null);
  const [text, setText] = useState("");
  const [done, setDone] = useState<ReadonlyMap<string, Partial<WhatsAppMessageRow>>>(new Map());

  function finish(id: string, change: Partial<WhatsAppMessageRow>): void {
    setDone((current) => new Map(current).set(id, change));
    setPending(null);
    void refresh();
  }

  const edit = trpc.whatsapp.editMessage.useMutation({
    onSuccess: (_, input) =>
      finish(input.messageId, { text: input.text.trim(), editedAt: new Date().toISOString() }),
    onError: () => {
      toast.error(WA_STRINGS.editFailed);
    },
  });
  const remove = trpc.whatsapp.deleteMessage.useMutation({
    onSuccess: (_, input) =>
      finish(input.messageId, {
        deleted: true,
        text: null,
        media: null,
        reactions: [],
        quoted: null,
        editedAt: null,
      }),
    onError: () => {
      toast.error(WA_STRINGS.deleteFailed);
    },
  });

  const patch = useCallback(
    (message: WhatsAppMessageRow) => {
      const change = done.get(message.id);
      return change === undefined || message.deleted ? message : { ...message, ...change };
    },
    [done],
  );

  const busy = edit.isPending || remove.isPending;
  const editing = pending?.kind === "edit";

  function confirm(): void {
    if (pending === null) return;
    const messageId = pending.message.id;
    if (pending.kind === "delete") remove.mutate({ messageId });
    else edit.mutate({ messageId, text });
  }

  return {
    handlers: {
      actor,
      onEdit: (message) => {
        setText(message.text ?? "");
        setPending({ kind: "edit", message });
      },
      onDelete: (message) => setPending({ kind: "delete", message }),
    },
    patch,
    dialogs: (
      <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? WA_STRINGS.editTitle : WA_STRINGS.deleteTitle}</DialogTitle>
            <DialogDescription>
              {editing ? WA_STRINGS.editHint : WA_STRINGS.deleteHint}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <Textarea
              rows={4}
              value={text}
              maxLength={WHATSAPP_TEXT_MAX}
              aria-label={WA_STRINGS.editTitle}
              onChange={(event) => setText(event.target.value)}
            />
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setPending(null)}>
              {WA_STRINGS.cancel}
            </Button>
            <Button
              variant={editing ? "default" : "destructive"}
              disabled={busy || (editing && text.trim() === "")}
              onClick={confirm}
            >
              {editing ? WA_STRINGS.save : WA_STRINGS.deleteForAll}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  };
}
