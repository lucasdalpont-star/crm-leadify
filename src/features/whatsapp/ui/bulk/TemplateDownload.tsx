"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { buildTemplateCsv, TEMPLATE_FILE_NAME, TEMPLATE_MIME } from "../../bulk/sheetTemplate";
import { BULK_STRINGS } from "./bulkStrings";

export function downloadTemplate(): void {
  const blob = new Blob([buildTemplateCsv()], { type: TEMPLATE_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = TEMPLATE_FILE_NAME;
  link.click();
  URL.revokeObjectURL(url);
}

export function TemplateDownload(): React.ReactNode {
  return (
    <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
      <p className="font-medium">{BULK_STRINGS.columnsTitle}</p>
      <p className="text-muted-foreground">{BULK_STRINGS.columnsHelp}</p>
      <p className="text-muted-foreground">{BULK_STRINGS.sheetHelp}</p>
      <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
        <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
        {BULK_STRINGS.downloadTemplate}
      </Button>
    </div>
  );
}
