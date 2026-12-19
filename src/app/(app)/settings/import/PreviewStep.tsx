"use client";
import { Button } from "@/components/ui/Button";
import { STRINGS } from "@/constants/strings";
import { rowErrorsText } from "@/features/import/rowErrorText";
import { trpc } from "@/lib/trpc-client";

const IMP = STRINGS.settings.importer;

export interface PreviewStepProps {
  batchId: string;
  validation: { valid: number; invalid: number };
  busy: boolean;
  onCommit: () => void;
  onBack: () => void;
}

const OUTCOME_ROWS = [
  ["create", IMP.outcomeCreate],
  ["update", IMP.outcomeUpdate],
  ["skip", IMP.outcomeSkip],
  ["conflict", IMP.outcomeConflict],
] as const;

function OutcomeSummary({
  loading,
  counts,
}: {
  loading: boolean;
  counts: { create: number; update: number; skip: number; conflict: number } | undefined;
}): React.ReactNode {
  if (loading) return <p className="text-sm text-muted-foreground">{IMP.outcomeLoading}</p>;
  if (counts === undefined) return null;
  return (
    <div className="space-y-1.5" data-testid="import-outcome">
      <h2 className="text-sm font-medium">{IMP.outcomeTitle}</h2>
      <ul className="space-y-0.5 text-sm tabular-nums">
        {OUTCOME_ROWS.filter(([key]) => counts[key] > 0).map(([key, text]) => (
          <li key={key}>{text(counts[key])}</li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {IMP.outcomeHintContacts} {IMP.outcomeHintRecords}
      </p>
    </div>
  );
}

export function PreviewStep({
  batchId,
  validation,
  busy,
  onCommit,
  onBack,
}: PreviewStepProps): React.ReactNode {
  const rows = trpc.import.listRows.useQuery({ batchId }).data ?? [];
  const invalid = rows.filter((r) => r.status === "invalid");
  const outcome = trpc.import.previewOutcome.useQuery({ batchId });

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-sm font-medium tabular-nums text-emerald-700">
          {IMP.valid(validation.valid)}
        </span>
        {validation.invalid > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-sm font-medium tabular-nums text-red-700">
            {IMP.withErrors(validation.invalid)}
          </span>
        )}
      </div>

      <OutcomeSummary loading={outcome.isLoading} counts={outcome.data} />

      {invalid.length > 0 && (
        <div className="space-y-1.5">
          <h2 className="text-sm font-medium">{IMP.rowErrors}</h2>
          <ul className="divide-y rounded-md border text-sm">
            {invalid.map((r) => (
              <li key={r.id} className="px-3 py-2">
                <span className="font-medium tabular-nums">#{r.rowNumber}</span>{" "}
                <span className="text-red-600">{rowErrorsText(r.errors)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onBack}>
          {IMP.backToMap}
        </Button>
        <Button
          type="button"
          disabled={validation.valid === 0 || busy}
          onClick={onCommit}
          size="sm"
        >
          {IMP.commitButton(validation.valid)}
        </Button>
      </div>
    </section>
  );
}
