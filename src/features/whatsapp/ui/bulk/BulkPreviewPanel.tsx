import type { UploadPreview } from "../../bulk/analyze";
import { BULK_STRINGS } from "./bulkStrings";

function Issues({
  items,
}: {
  items: { line: number; raw: string; reason: string }[];
}): React.ReactNode {
  if (items.length === 0) return null;
  return (
    <ul className="divide-y rounded-md border text-xs">
      {items.map((item) => (
        <li key={`${item.line}-${item.reason}`} className="flex flex-wrap gap-2 px-3 py-1.5">
          <span className="text-muted-foreground">{BULK_STRINGS.line(item.line)}</span>
          <span className="tabular-nums">{item.raw === "" ? "-" : item.raw}</span>
          <span className="text-destructive">{item.reason}</span>
        </li>
      ))}
    </ul>
  );
}

export function BulkPreviewPanel({ preview }: { preview: UploadPreview }): React.ReactNode {
  return (
    <section aria-label={BULK_STRINGS.previewTitle} className="space-y-3 rounded-md border p-3">
      <h2 className="text-sm font-medium">{BULK_STRINGS.previewTitle}</h2>
      <ul className="space-y-0.5 text-sm">
        <li>{BULK_STRINGS.totalRows(preview.totalRows)}</li>
        <li className="font-medium">{BULK_STRINGS.validCount(preview.validCount)}</li>
        {preview.optedOutCount > 0 && <li>{BULK_STRINGS.optedOut(preview.optedOutCount)}</li>}
        {preview.invalidCount > 0 && <li>{BULK_STRINGS.invalidCount(preview.invalidCount)}</li>}
        {preview.duplicateCount > 0 && (
          <li>{BULK_STRINGS.duplicateCount(preview.duplicateCount)}</li>
        )}
      </ul>
      {preview.sample.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-medium text-muted-foreground">{BULK_STRINGS.sampleTitle}</h3>
          <ul className="space-y-1.5">
            {preview.sample.map((row) => (
              <li key={row.phone} className="rounded-md bg-muted/50 p-2 text-sm">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {row.phone}
                  {row.name !== "" && ` - ${row.name}`}
                </p>
                <p className="whitespace-pre-wrap">{row.message}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {preview.invalid.length + preview.duplicates.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-medium text-muted-foreground">{BULK_STRINGS.issuesTitle}</h3>
          <Issues items={preview.invalid} />
          <Issues items={preview.duplicates} />
        </div>
      )}
    </section>
  );
}
