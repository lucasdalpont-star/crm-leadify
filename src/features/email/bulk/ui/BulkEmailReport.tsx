"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Progress } from "@/components/ui/Progress";
import { EMAIL_BULK_REFRESH_MS, type EmailBulkCampaignStatus } from "@/constants/emailBulk";
import { trpc } from "@/lib/trpc-client";
import type { BulkAction } from "../store";
import { excludedLines } from "./BulkRecipients";
import {
  BULK_EMAIL_PATH,
  BULK_EMAIL_RECIPIENT_LABELS,
  BULK_EMAIL_STATUS_LABELS,
  BULK_EMAIL_STRINGS as S,
} from "./strings";

const ACTIONS: Record<EmailBulkCampaignStatus, BulkAction[]> = {
  draft: ["start", "cancel"],
  sending: ["pause", "cancel"],
  paused: ["resume", "cancel"],
  completed: [],
  canceled: [],
};

const LABELS: Record<BulkAction, string> = {
  start: S.start,
  pause: S.pause,
  resume: S.resume,
  cancel: S.cancel,
};

const CONFIRMATIONS: Partial<Record<BulkAction, string>> = {
  start: S.confirmStart,
  cancel: S.confirmCancel,
};

function Counter({ label, value }: { label: string; value: number }): React.ReactNode {
  return (
    <div className="rounded-md border p-3 text-center">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function BulkEmailReport({ campaignId }: { campaignId: string }): React.ReactNode {
  const [confirming, setConfirming] = useState<BulkAction | null>(null);
  const utils = trpc.useUtils();
  const q = trpc.email.bulk.get.useQuery(
    { campaignId },
    { refetchInterval: EMAIL_BULK_REFRESH_MS },
  );
  const control = trpc.email.bulk.control.useMutation({
    onSuccess: () => utils.email.bulk.get.invalidate({ campaignId }),
  });
  const c = q.data;
  if (c === undefined)
    return (
      <p className="p-4 text-sm text-muted-foreground">{q.isError ? S.loadFailed : S.loading}</p>
    );
  const total = c.pending + c.sent + c.failed + c.skipped;
  const run = (action: BulkAction): void => {
    if (CONFIRMATIONS[action] === undefined) control.mutate({ campaignId, action });
    else setConfirming(action);
  };
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <Link href={BULK_EMAIL_PATH} className="text-sm text-muted-foreground hover:underline">
        {S.back}
      </Link>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{c.name}</h1>
        <Badge variant="secondary">{BULK_EMAIL_STATUS_LABELS[c.status]}</Badge>
        {ACTIONS[c.status].map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "cancel" ? "outline" : "default"}
            disabled={control.isPending}
            onClick={() => run(action)}
          >
            {LABELS[action]}
          </Button>
        ))}
      </header>
      {control.isError && (
        <p role="alert" className="text-sm text-destructive">
          {S.actionFailed} {control.error.message}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {c.mailbox} · {c.subject} ·{" "}
        {S.limits({
          min: c.intervalMinSeconds / 60,
          max: c.intervalMaxSeconds / 60,
          daily: c.dailyLimit,
          start: c.windowStartHour,
          end: c.windowEndHour,
        })}
      </p>
      {c.lastNote !== null && <p className="text-sm text-amber-600">{c.lastNote}</p>}
      <Progress label={S.progress} value={total - c.pending} max={Math.max(total, 1)} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Counter label={S.pending} value={c.pending} />
        <Counter label={S.sent} value={c.sent} />
        <Counter label={S.failed} value={c.failed} />
        <Counter label={S.skipped} value={c.skipped} />
      </div>
      {excludedLines(c.excluded).length > 0 && (
        <p className="text-xs text-muted-foreground">
          {S.excludedTitle}: {excludedLines(c.excluded).join("; ")}.
        </p>
      )}
      {c.status === "sending" && c.nextSendAt !== null && (
        <p className="text-sm text-muted-foreground">
          {S.nextSend}: {new Date(c.nextSendAt).toLocaleString("pt-BR")}
        </p>
      )}
      <section aria-label={S.contacts} className="space-y-2">
        <h2 className="text-sm font-medium">{S.contacts}</h2>
        <ul className="divide-y rounded-md border text-sm">
          {c.recipients.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span>{r.name}</span>
              <span className="text-muted-foreground">{r.email}</span>
              <Badge variant={r.status === "failed" ? "destructive" : "secondary"}>
                {BULK_EMAIL_RECIPIENT_LABELS[r.status]}
              </Badge>
              {r.sentAt !== null && (
                <span className="text-muted-foreground">
                  {new Date(r.sentAt).toLocaleString("pt-BR")}
                </span>
              )}
              <span className="text-muted-foreground">{r.error}</span>
            </li>
          ))}
        </ul>
      </section>
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={confirming === null ? "" : LABELS[confirming]}
        description={confirming === null ? "" : (CONFIRMATIONS[confirming] ?? "")}
        confirmLabel={confirming === null ? "" : LABELS[confirming]}
        destructive={confirming === "cancel"}
        onConfirm={() => {
          if (confirming !== null) control.mutate({ campaignId, action: confirming });
          setConfirming(null);
        }}
      />
    </div>
  );
}
