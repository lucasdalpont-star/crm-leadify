"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/buttonVariants";
import { EMAIL_BULK_REFRESH_MS } from "@/constants/emailBulk";
import { trpc } from "@/lib/trpc-client";
import {
  BULK_EMAIL_NEW_PATH,
  BULK_EMAIL_STATUS_LABELS,
  bulkEmailHref,
  BULK_EMAIL_STRINGS as S,
} from "./strings";

export function BulkEmailList(): React.ReactNode {
  const q = trpc.email.bulk.list.useQuery(undefined, { refetchInterval: EMAIL_BULK_REFRESH_MS });
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">{S.title}</h1>
        <Link href={BULK_EMAIL_NEW_PATH} className={buttonVariants({ size: "sm" })}>
          {S.newBatch}
        </Link>
      </header>
      {q.data === undefined && (
        <p className="text-sm text-muted-foreground">{q.isError ? S.loadFailed : S.loading}</p>
      )}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">{S.empty}</p>}
      {q.data !== undefined && q.data.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {q.data.map((c) => (
            <li key={c.id}>
              <Link
                href={bulkEmailHref(c.id)}
                className="flex flex-wrap items-center gap-3 px-3 py-2 hover:bg-accent"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                <Badge variant="secondary">{BULK_EMAIL_STATUS_LABELS[c.status]}</Badge>
                <span className="text-muted-foreground tabular-nums">
                  {S.sent} {c.sent} · {S.pending} {c.pending} · {S.failed} {c.failed} · {S.skipped}{" "}
                  {c.skipped}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
