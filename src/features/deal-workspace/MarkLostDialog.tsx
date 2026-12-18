"use client";
import { GraduationCap } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { Combobox } from "@/components/ui/Combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/Textarea";
import { useDealActionError } from "@/features/deal-workspace/DealActionErrorProvider";
import { readCsrfToken } from "@/utils/csrfCookie";
import { markLostAction } from "./actions";

const NO_PRESET_REASON_LABEL = "Sem motivo predefinido";
const PICK_REASON_LABEL = "Selecione um motivo da perda";
const COMMENT_ID = "mark-lost-comment";

export interface MarkLostDialogProps {
  dealId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lostReasonOptions: Array<{ id: string; name: string }>;
  lostReasonRequired?: boolean;
  onSuccess: () => void;
}

export function MarkLostDialog({
  dealId,
  open,
  onOpenChange,
  lostReasonOptions,
  lostReasonRequired = false,
  onSuccess,
}: MarkLostDialogProps): React.ReactNode {
  const reportError = useDealActionError();
  const [reasonId, setReasonId] = useState("");
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const reasonRequired = lostReasonRequired && lostReasonOptions.length > 0;
  const reasonMissing = reasonRequired && reasonId === "";

  function reset(): void {
    setReasonId("");
    setComment("");
  }

  function change(next: boolean): void {
    if (!next) reset();
    onOpenChange(next);
  }

  async function submit(): Promise<void> {
    setPending(true);
    const r = await markLostAction(
      {
        dealId,
        lostReasonId: reasonId === "" ? null : reasonId,
        lostReason: comment.trim() === "" ? null : comment.trim(),
      },
      readCsrfToken(),
    );
    setPending(false);
    if (r.ok) {
      reset();
      onOpenChange(false);
      onSuccess();
    } else {
      reportError(r.error);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Marcar como perdido</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {lostReasonOptions.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">
                {reasonRequired ? "Motivo da perda (obrigatório)" : "Motivo da perda"}
              </span>
              <Combobox
                ariaLabel="Motivo da perda"
                value={reasonId}
                onChange={setReasonId}
                placeholder={reasonRequired ? PICK_REASON_LABEL : NO_PRESET_REASON_LABEL}
                options={[
                  ...(reasonRequired ? [] : [{ value: "", label: NO_PRESET_REASON_LABEL }]),
                  ...lostReasonOptions.map((r) => ({ value: r.id, label: r.name })),
                ]}
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={COMMENT_ID} className="text-sm font-medium">
              Comentários (opcional)
            </label>
            <Textarea
              id={COMMENT_ID}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Gerencie os motivos de perda na{" "}
            <a
              href="/settings/company/lost-reasons"
              className="text-primary underline underline-offset-2 hover:opacity-90"
            >
              página de configurações da empresa
            </a>
            .
          </p>
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            <GraduationCap className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Informar o motivo da perda ajuda você a entender melhor as tendências e as
              circunstâncias quando olhar o histórico dos seus negócios.
            </span>
          </div>
        </div>
        <DialogFooter>
          <button
            type="button"
            onClick={() => change(false)}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pending || reasonMissing}
            onClick={() => void submit()}
            className="rounded-md bg-destructive px-3 py-1.5 text-sm font-medium text-destructive-foreground transition-[opacity,scale] duration-150 ease-out hover:opacity-90 active:not-disabled:scale-[0.96] disabled:opacity-50"
          >
            Marcar como perdido
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
