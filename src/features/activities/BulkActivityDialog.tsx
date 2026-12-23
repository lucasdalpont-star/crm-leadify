"use client";
import type React from "react";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BulkActivityFields } from "./BulkActivityFields";
import {
  type BulkActivityTarget,
  createdSummary,
  failedSummary,
  failureLines,
} from "./bulkActivityCopy";
import { type BulkActivityReport, useBulkActivityForm } from "./useBulkActivityForm";

function Report({ report }: { report: BulkActivityReport }): React.ReactNode {
  return (
    <div role="status" className="flex flex-col gap-1">
      <p className="font-medium">{createdSummary(report.created)}</p>
      {report.failures.length > 0 && (
        <>
          <p>{failedSummary(report.failures.length)}</p>
          <ul className="text-muted-foreground">
            {failureLines(report.failures).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function saveLabel(pending: boolean, count: number): string {
  if (pending) return "Criando...";
  return count === 1 ? "Criar 1 atividade" : `Criar ${count} atividades`;
}

export function BulkActivityDialog({
  target,
  ids,
  onClose,
  onCreated,
}: {
  target: BulkActivityTarget;
  ids: string[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactNode {
  const form = useBulkActivityForm({ target, ids, onCreated });

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o && !form.pending) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[90vh] max-w-xl gap-0 overflow-y-auto bg-card p-0"
      >
        <DialogHeader className="border-b px-5 py-3">
          <DialogTitle className="text-base font-semibold">Adicionar atividade</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 px-5 py-4 text-sm">
          {form.report === null ? (
            <BulkActivityFields target={target} form={form} />
          ) : (
            <Report report={form.report} />
          )}
          {form.error !== null && (
            <p
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive"
            >
              {form.error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
          {form.report === null ? (
            <>
              <Button variant="outline" size="sm" disabled={form.pending} onClick={onClose}>
                Cancelar
              </Button>
              <Button size="sm" disabled={form.pending} onClick={() => void form.submit()}>
                {saveLabel(form.pending, ids.length)}
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={onClose}>
              Fechar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
