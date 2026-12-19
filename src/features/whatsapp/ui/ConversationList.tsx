"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { trpc } from "@/lib/trpc-client";
import { useMountedViewerZone } from "@/lib/useMountedViewerZone";
import { cn } from "@/lib/utils";
import type { WhatsAppAccountSummary, WhatsAppListView } from "../types";
import { BULK_PATH, BULK_STRINGS } from "./bulk/bulkStrings";
import { ConversationRow } from "./ConversationRow";
import { waListHref } from "./routes";
import { WA_STRINGS } from "./strings";

const VIEWS: { view: WhatsAppListView; label: string }[] = [
  { view: "inbox", label: WA_STRINGS.viewInbox },
  { view: "unread", label: WA_STRINGS.viewUnread },
  { view: "read", label: WA_STRINGS.viewRead },
  { view: "mine", label: WA_STRINGS.viewMine },
  { view: "unassigned", label: WA_STRINGS.viewUnassigned },
  { view: "archived", label: WA_STRINGS.viewArchived },
];

const EMPTY: Record<WhatsAppListView, string> = {
  inbox: WA_STRINGS.emptyInbox,
  unread: WA_STRINGS.emptyUnread,
  read: WA_STRINGS.emptyRead,
  mine: WA_STRINGS.emptyMine,
  unassigned: WA_STRINGS.emptyUnassigned,
  archived: WA_STRINGS.emptyArchived,
};

function ViewTabs({
  accountId,
  view,
}: {
  accountId: string | null;
  view: WhatsAppListView;
}): React.ReactNode {
  return (
    <nav aria-label={WA_STRINGS.filters} className="flex gap-1 overflow-x-auto">
      {VIEWS.map((v) => (
        <Link
          key={v.view}
          href={waListHref(accountId, v.view)}
          aria-current={view === v.view ? "page" : undefined}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            view === v.view
              ? "bg-accent font-medium text-accent-foreground"
              : "text-foreground hover:bg-accent",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

export function ConversationList({
  accounts,
  accountId,
  conversationId,
  view,
}: {
  accounts: WhatsAppAccountSummary[];
  accountId: string | null;
  conversationId: string | null;
  view: WhatsAppListView;
}): React.ReactNode {
  const router = useRouter();
  const zone = useMountedViewerZone();
  const q = trpc.whatsapp.list.useInfiniteQuery(
    { accountId: accountId ?? undefined, view },
    { getNextPageParam: (last) => last.nextCursor ?? undefined },
  );
  const rows = q.data?.pages.flatMap((p) => p.rows) ?? [];
  const names = new Map(accounts.map((a) => [a.id, a.displayName]));
  const showAccount = accountId === null && accounts.length > 1;

  return (
    <section aria-label={WA_STRINGS.conversations} className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 space-y-2 border-b p-3">
        {accounts.length > 1 && (
          <Select
            ariaLabel={WA_STRINGS.accountSwitcher}
            value={accountId ?? ""}
            onChange={(id) => router.push(waListHref(id === "" ? null : id, view))}
            options={[
              { value: "", label: WA_STRINGS.allNumbers },
              ...accounts.map((a) => ({ value: a.id, label: a.displayName })),
            ]}
            triggerClassName="w-full"
          />
        )}
        <ViewTabs accountId={accountId} view={view} />
        <Link
          href={BULK_PATH}
          className="block rounded-md px-2.5 py-1.5 text-sm text-primary hover:bg-accent"
        >
          {BULK_STRINGS.link}
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {q.isPending ? (
          <p className="p-4 text-sm text-muted-foreground">{WA_STRINGS.loading}</p>
        ) : q.isError ? (
          <div role="alert" className="space-y-2 p-4 text-sm text-destructive">
            <p>{WA_STRINGS.loadFailed}</p>
            <p className="text-xs">{WA_STRINGS.errorId(q.error.message)}</p>
            <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
              {WA_STRINGS.retry}
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{EMPTY[view]}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <ConversationRow
                key={row.id}
                conversation={row}
                view={view}
                active={row.id === conversationId}
                zone={zone}
                accountName={showAccount ? (names.get(row.accountId) ?? null) : null}
              />
            ))}
          </ul>
        )}
        {q.hasNextPage && (
          <div className="flex justify-center p-3">
            <Button
              variant="outline"
              size="sm"
              disabled={q.isFetchingNextPage}
              onClick={() => void q.fetchNextPage()}
            >
              {q.isFetchingNextPage ? WA_STRINGS.loadingMore : WA_STRINGS.loadMore}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
