"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/buttonVariants";
import { trpc } from "@/lib/trpc-client";
import { useMountedViewerZone } from "@/lib/useMountedViewerZone";
import { cn } from "@/lib/utils";
import type { WhatsAppConversationDetail, WhatsAppMessageRow } from "../types";
import { Composer } from "./Composer";
import { ConversationHeader } from "./ConversationHeader";
import type { LocalSendState } from "./MessageBubble";
import { MessageList } from "./MessageList";
import { WA_SETTINGS_PATH, waListHref } from "./routes";
import { WA_STRINGS } from "./strings";
import { localRow, useLocalSends } from "./useLocalSends";
import { useMessageChanges } from "./useMessageChanges";
import { useOlderMessages } from "./useOlderMessages";
import { useWhatsAppInvalidate } from "./useWhatsAppInvalidate";
import { useWhatsAppAccess } from "./WhatsAppAccessProvider";

interface ConversationPaneProps {
  conversationId: string;
  compact?: boolean;
  autoMarkRead?: boolean;
  initialData?: WhatsAppConversationDetail;
  className?: string;
  focusComposer?: boolean;
}

function CannotReply({ canManage }: { canManage: boolean }): React.ReactNode {
  return (
    <section
      aria-label={WA_STRINGS.cannotReplyTitle}
      className="shrink-0 space-y-1 border-t bg-muted/40 p-3 text-sm"
    >
      <p className="font-medium">{WA_STRINGS.cannotReplyTitle}</p>
      <p className="text-muted-foreground">{WA_STRINGS.cannotReplyBody}</p>
      {canManage ? (
        <Link
          href={WA_SETTINGS_PATH}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-1")}
        >
          {WA_STRINGS.cannotReplyAdmin}
        </Link>
      ) : (
        <p className="text-muted-foreground">{WA_STRINGS.cannotReplyMember}</p>
      )}
    </section>
  );
}

function PaneMessage({ children }: { children: React.ReactNode }): React.ReactNode {
  return (
    <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function ConversationPane({
  conversationId,
  compact = false,
  autoMarkRead = true,
  initialData,
  className,
  focusComposer = false,
}: ConversationPaneProps): React.ReactNode {
  const router = useRouter();
  const zone = useMountedViewerZone();
  const utils = trpc.useUtils();
  const { canManage, userId } = useWhatsAppAccess();
  const invalidate = useWhatsAppInvalidate();
  const query = trpc.whatsapp.conversation.useQuery({ conversationId }, { initialData });
  const data = query.data;
  const markRead = trpc.whatsapp.markRead.useMutation({ onSuccess: () => void invalidate() });
  const react = trpc.whatsapp.react.useMutation({
    onSuccess: () => void invalidate(),
    onError: () => {
      toast.error(WA_STRINGS.actionFailed);
    },
  });
  const favorite = trpc.whatsapp.favoriteSticker.useMutation({
    onSuccess: () => {
      void utils.whatsapp.stickers.invalidate();
      void invalidate();
    },
    onError: () => {
      toast.error(WA_STRINGS.actionFailed);
    },
  });
  const [replyTo, setReplyTo] = useState<WhatsAppMessageRow | null>(null);

  const fetchOlder = useCallback(
    (cursor: string) => utils.whatsapp.conversation.fetch({ conversationId, cursor }),
    [utils, conversationId],
  );
  const older = useOlderMessages(data, fetchOlder);
  const settle = useCallback(() => invalidate(), [invalidate]);
  const local = useLocalSends(settle);

  const unread = data?.conversation.unreadCount ?? 0;
  const markReadMutate = markRead.mutate;
  useEffect(() => {
    if (autoMarkRead && unread > 0) markReadMutate({ conversationId });
  }, [autoMarkRead, unread, conversationId, markReadMutate]);

  const changes = useMessageChanges({ userId, canManage }, invalidate);
  const patch = changes.patch;
  const messages = useMemo(
    () => [...older.messages.map(patch), ...local.sends.map(localRow)],
    [older.messages, local.sends, patch],
  );
  const locals = useMemo(() => {
    const map = new Map<string, LocalSendState>();
    for (const item of local.sends)
      map.set(item.localId, {
        failed: item.status === "failed",
        onRetry: () => local.retry(item.localId),
        onDiscard: () => local.discard(item.localId),
      });
    return map;
  }, [local]);

  const onCopy = useCallback((message: WhatsAppMessageRow) => {
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(message.text ?? ""))
      .then(() => toast.success(WA_STRINGS.copied))
      .catch(() => toast.error(WA_STRINGS.copyFailed));
  }, []);

  if (query.isError && data === undefined)
    return (
      <PaneMessage>
        <div className="space-y-2">
          <p role="alert">
            {query.error.data?.code === "NOT_FOUND"
              ? WA_STRINGS.dealCard.noAccess
              : WA_STRINGS.messageLoadFailed}
          </p>
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            {WA_STRINGS.retry}
          </button>
        </div>
      </PaneMessage>
    );
  if (data === undefined) return <PaneMessage>{WA_STRINGS.loading}</PaneMessage>;

  const { conversation, account } = data;
  const listHref = waListHref(conversation.accountId);
  return (
    <section
      aria-label={WA_STRINGS.conversation}
      className={cn("flex min-h-0 flex-1 flex-col bg-background", className)}
    >
      <ConversationHeader
        conversation={conversation}
        accountName={account.displayName}
        backHref={compact ? null : listHref}
        onLeave={() => router.push(listHref)}
        compact={compact}
      />
      <MessageList
        messages={messages}
        zone={zone}
        canReply={data.canReply}
        locals={locals}
        canLoadOlder={older.canLoadOlder}
        loadingOlder={older.loading}
        olderFailed={older.failed}
        onLoadOlder={older.loadOlder}
        onReply={setReplyTo}
        onReact={(message, emoji) => react.mutate({ messageId: message.id, emoji })}
        onCopy={onCopy}
        changes={changes.handlers}
        onFavorite={(message) =>
          favorite.mutate({ messageId: message.id, favorite: message.stickerFavorite !== true })
        }
        className={compact ? "max-h-96" : undefined}
      />
      {changes.dialogs}
      {data.canReply ? (
        <Composer
          key={conversationId}
          conversationId={conversationId}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onSend={local.send}
          focusOnMount={focusComposer}
        />
      ) : (
        <CannotReply canManage={canManage} />
      )}
    </section>
  );
}
