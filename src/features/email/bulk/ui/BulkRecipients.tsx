"use client";

import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import type { EmailBulkExcluded } from "@/db/schema/emailBulk";
import type { AudienceMember } from "../audience";
import { BULK_EMAIL_STRINGS as S } from "./strings";

export function excludedLines(excluded: EmailBulkExcluded): string[] {
  const lines: [number, (n: number) => string][] = [
    [excluded.noEmail, S.noEmail],
    [excluded.invalid, S.invalid],
    [excluded.duplicate, S.duplicate],
    [excluded.suppressed, S.suppressed],
    [excluded.contacted, S.contacted],
  ];
  return lines.filter(([n]) => n > 0).map(([n, label]) => label(n));
}

export function BulkRecipients({
  members,
  excluded,
  unchecked,
  onChange,
}: {
  members: AudienceMember[];
  excluded: EmailBulkExcluded;
  unchecked: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
}): React.ReactNode {
  const toggle = (dealId: string, checked: boolean): void => {
    const next = new Set(unchecked);
    if (checked) next.delete(dealId);
    else next.add(dealId);
    onChange(next);
  };
  const left = excludedLines(excluded);
  const chosen = members.filter((m) => !unchecked.has(m.dealId)).length;
  return (
    <div className="space-y-2 text-sm">
      {left.length > 0 && (
        <p className="text-muted-foreground">
          {S.excludedTitle}: {left.join("; ")}.
        </p>
      )}
      {members.length === 0 ? (
        <p>{S.noRecipients}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex-1">{S.selected(chosen, members.length)}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => onChange(new Set())}>
              {S.selectAll}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(new Set(members.map((m) => m.dealId)))}
            >
              {S.clearAll}
            </Button>
          </div>
          <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
            {members.map((m) => (
              <li key={m.dealId} className="flex items-center gap-3 px-3 py-2">
                <Checkbox
                  checked={!unchecked.has(m.dealId)}
                  onCheckedChange={(v) => toggle(m.dealId, v)}
                  label={m.name}
                />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                <span className="truncate text-muted-foreground">{m.email}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
