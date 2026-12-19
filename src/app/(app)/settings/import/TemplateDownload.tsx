"use client";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { STRINGS } from "@/constants/strings";
import {
  hasTemplate,
  templateColumns,
  templateCsv,
  templateFilename,
} from "@/features/import/importTemplates";
import type { ImportTarget } from "@/features/import/wizardState";

const IMP = STRINGS.settings.importer;

function download(target: ImportTarget): void {
  const blob = new Blob([templateCsv(target)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = templateFilename(target);
  link.click();
  URL.revokeObjectURL(url);
}

export function TemplateDownload({ target }: { target: ImportTarget }): React.ReactNode {
  if (!hasTemplate(target)) return null;
  const columns = templateColumns(target);
  return (
    <section
      data-testid="import-template"
      className="space-y-3 rounded-lg border bg-muted/30 p-4 text-sm"
    >
      <div className="space-y-1">
        <h2 className="font-medium">{IMP.templateTitle}</h2>
        <p className="text-muted-foreground">{IMP.templateIntro}</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => download(target)}>
        <Download aria-hidden="true" className="h-4 w-4" />
        {IMP.templateDownload}
      </Button>
      <div className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {IMP.templateColumnsTitle}
        </h3>
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {columns.map((c) => (
            <li key={c.header}>
              <span className="font-medium text-foreground">{c.header}</span>: {c.hint}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-muted-foreground">{IMP.templateCustomFields}</p>
      <p className="text-xs text-muted-foreground">{IMP.templateExcelHint}</p>
    </section>
  );
}
