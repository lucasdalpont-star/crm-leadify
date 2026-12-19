"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Progress } from "@/components/ui/Progress";
import {
  WHATSAPP_BULK_REFRESH_MS,
  type WhatsAppBulkCampaignStatus,
} from "@/constants/whatsappBulk";
import { trpc } from "@/lib/trpc-client";
import type { CampaignAction } from "../../bulk/store";
import { WA_STRINGS } from "../strings";
import {
  BULK_PATH,
  BULK_STRINGS,
  CAMPAIGN_STATUS_LABELS,
  RECIPIENT_STATUS_LABELS,
} from "./bulkStrings";

const ACTIONS_BY_STATUS: Record<WhatsAppBulkCampaignStatus, CampaignAction[]> = {
  draft: ["start", "cancel"],
  sending: ["pause", "cancel"],
  paused: ["resume", "cancel"],
  completed: [],
  canceled: [],
};

const ACTION_LABELS: Record<CampaignAction, string> = {
  start: BULK_STRINGS.start,
  pause: BULK_STRINGS.pause,
  resume: BULK_STRINGS.resume,
  cancel: BULK_STRINGS.cancel,
};

const CONFIRMATIONS: Partial<Record<CampaignAction, string>> = {
  start: BULK_STRINGS.confirmStart,
  cancel: BULK_STRINGS.confirmCancel,
};

function Counter({ label, value }: { label: string; value: number }): React.ReactNode {
  return (
    <div className="rounded-md border p-3 text-center">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function BulkCampaignReport({ campaignId }: { campaignId: string }): React.ReactNode {
  const router = useRouter();
  const [confirming, setConfirming] = useState<CampaignAction | null>(null);
  const utils = trpc.useUtils();
  const q = trpc.whatsapp.bulk.get.useQuery(
    { campaignId },
    { refetchInterval: WHATSAPP_BULK_REFRESH_MS },
  );
  const control = trpc.whatsapp.bulk.control.useMutation({
    onSuccess: () => utils.whatsapp.bulk.get.invalidate({ campaignId }),
  });
  const c = q.data;
  if (c === undefined)
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {q.isError ? BULK_STRINGS.loadFailed : BULK_STRINGS.loading}
      </p>
    );
  const total = c.pending + c.sent + c.failed + c.skipped;
  const run = (action: CampaignAction): void => {
    if (CONFIRMATIONS[action] !== undefined) setConfirming(action);
    else control.mutate({ campaignId, action });
  };
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <Link href={BULK_PATH} className="text-sm text-muted-foreground hover:underline">
        {BULK_STRINGS.back}
      </Link>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{c.name}</h1>
        <Badge variant="secondary">{CAMPAIGN_STATUS_LABELS[c.status]}</Badge>
        {ACTIONS_BY_STATUS[c.status].map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "cancel" ? "outline" : "default"}
            disabled={control.isPending}
            onClick={() => run(action)}
          >
            {ACTION_LABELS[action]}
          </Button>
        ))}
      </header>
      {control.isError && (
        <p role="alert" className="text-sm text-destructive">
          {BULK_STRINGS.actionFailed} {control.error.message}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        {c.accountName} -{" "}
        {BULK_STRINGS.limits({
          min: c.intervalMinSeconds,
          max: c.intervalMaxSeconds,
          daily: c.dailyLimit,
          start: c.windowStartHour,
          end: c.windowEndHour,
        })}
      </p>
      {c.lastNote !== null && <p className="text-sm text-amber-600">{c.lastNote}</p>}
      <Progress label={BULK_STRINGS.progress} value={total - c.pending} max={Math.max(total, 1)} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Counter label={BULK_STRINGS.sent} value={c.sent} />
        <Counter label={BULK_STRINGS.failed} value={c.failed} />
        <Counter label={BULK_STRINGS.pending} value={c.pending} />
        <Counter label={BULK_STRINGS.skipped} value={c.skipped} />
      </div>
      <p className="text-xs text-muted-foreground">
        {BULK_STRINGS.invalidCount(c.invalidCount)}; {BULK_STRINGS.duplicateCount(c.duplicateCount)}
        .
      </p>
      {c.status === "sending" && c.nextSendAt !== null && (
        <p className="text-sm text-muted-foreground">
          {BULK_STRINGS.nextSend}: {new Date(c.nextSendAt).toLocaleString("pt-BR")}
        </p>
      )}
      <section aria-label={BULK_STRINGS.problemsTitle} className="space-y-2">
        <h2 className="text-sm font-medium">{BULK_STRINGS.problemsTitle}</h2>
        {c.problems.length === 0 ? (
          <p className="text-sm text-muted-foreground">{BULK_STRINGS.noProblems}</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {c.problems.map((p) => (
              <li key={`${p.phone}-${p.status}`} className="flex flex-wrap gap-2 px-3 py-2">
                <span className="tabular-nums">{p.phone}</span>
                {p.name !== null && <span className="text-muted-foreground">{p.name}</span>}
                <Badge variant="destructive">{RECIPIENT_STATUS_LABELS[p.status]}</Badge>
                <span className="text-muted-foreground">{p.error}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={confirming === null ? "" : ACTION_LABELS[confirming]}
        description={confirming === null ? "" : (CONFIRMATIONS[confirming] ?? "")}
        confirmLabel={confirming === null ? "" : ACTION_LABELS[confirming]}
        destructive={confirming === "cancel"}
        onConfirm={() => {
          if (confirming !== null) control.mutate({ campaignId, action: confirming });
          setConfirming(null);
        }}
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() => router.push(`/inbox/whatsapp/${c.accountId}`)}
      >
        {BULK_STRINGS.openConversations} ({WA_STRINGS.title})
      </Button>
    </div>
  );
}
