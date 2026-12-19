"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { buttonVariants } from "@/components/ui/buttonVariants";
import { EmptyState } from "@/components/ui/EmptyState";
import { useInboxRealtime } from "@/features/email/useInboxRealtime";
import { trpc } from "@/lib/trpc-client";
import { cn } from "@/lib/utils";
import type { WhatsAppAccountSummary } from "../types";
import { BULK_PATH } from "./bulk/bulkStrings";
import { ConversationList } from "./ConversationList";
import { parseWaView, WA_SETTINGS_PATH } from "./routes";
import { WA_STRINGS } from "./strings";
import { useWhatsAppAccess } from "./WhatsAppAccessProvider";

function routeId(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

export function WhatsAppInboxShell({
  selfActorId,
  initialAccounts,
  children,
}: {
  selfActorId: string;
  initialAccounts: WhatsAppAccountSummary[];
  children: React.ReactNode;
}): React.ReactNode {
  useInboxRealtime({ selfActorId });
  const params = useParams<{ accountId?: string; conversationId?: string }>();
  const view = parseWaView(useSearchParams().get("view"));
  const { canManage } = useWhatsAppAccess();
  const accounts = trpc.whatsapp.accounts.useQuery(undefined, { initialData: initialAccounts });
  const list = accounts.data;
  const accountId = routeId(params.accountId);
  const conversationId = routeId(params.conversationId);
  const bulkOpen = usePathname().startsWith(BULK_PATH);
  const detailOpen = conversationId !== null || bulkOpen;

  if (list.length === 0)
    return (
      <main aria-label={WA_STRINGS.title} className="flex h-full items-center justify-center">
        <EmptyState
          title={WA_STRINGS.title}
          body={canManage ? WA_STRINGS.noAccountsAdmin : WA_STRINGS.noAccounts}
          action={
            canManage ? (
              <Link href={WA_SETTINGS_PATH} className={cn(buttonVariants({ size: "md" }))}>
                {WA_STRINGS.openSettings}
              </Link>
            ) : undefined
          }
        />
      </main>
    );

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-lg border bg-card">
      <div
        className={cn(
          "min-h-0 w-full shrink-0 border-r md:w-80 lg:w-96",
          detailOpen && "hidden md:block",
        )}
      >
        <ConversationList
          accounts={list}
          accountId={accountId}
          conversationId={conversationId}
          view={view}
        />
      </div>
      <main
        aria-label={WA_STRINGS.conversation}
        className={cn("min-h-0 min-w-0 flex-1 flex-col", detailOpen ? "flex" : "hidden md:flex")}
      >
        {children}
      </main>
    </div>
  );
}
