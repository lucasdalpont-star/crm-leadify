"use client";

import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/buttonVariants";
import { WHATSAPP_BULK_REFRESH_MS } from "@/constants/whatsappBulk";
import { trpc } from "@/lib/trpc-client";
import { cn } from "@/lib/utils";
import {
  BULK_NEW_PATH,
  BULK_STRINGS,
  bulkCampaignHref,
  CAMPAIGN_STATUS_LABELS,
} from "./bulkStrings";

export function BulkWarning(): React.ReactNode {
  return (
    <Alert>
      <AlertTitle>{BULK_STRINGS.warningTitle}</AlertTitle>
      <AlertDescription>{BULK_STRINGS.warning}</AlertDescription>
    </Alert>
  );
}

export function BulkCampaignList(): React.ReactNode {
  const q = trpc.whatsapp.bulk.list.useQuery(undefined, {
    refetchInterval: WHATSAPP_BULK_REFRESH_MS,
  });
  const rows = q.data ?? [];
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">{BULK_STRINGS.title}</h1>
        <Link href={BULK_NEW_PATH} className={cn(buttonVariants({ size: "md" }))}>
          {BULK_STRINGS.newCampaign}
        </Link>
      </header>
      <BulkWarning />
      {q.isPending ? (
        <p className="text-sm text-muted-foreground">{BULK_STRINGS.loading}</p>
      ) : q.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {BULK_STRINGS.loadFailed}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{BULK_STRINGS.empty}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {rows.map((c) => (
            <li key={c.id}>
              <Link
                href={bulkCampaignHref(c.id)}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                <span className="text-muted-foreground">{c.accountName}</span>
                <span className="tabular-nums text-muted-foreground">
                  {c.sent}/{c.pending + c.sent + c.failed + c.skipped}
                </span>
                <Badge variant="secondary">{CAMPAIGN_STATUS_LABELS[c.status]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
