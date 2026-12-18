"use client";
import type React from "react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface BulkDeleteButtonProps {
  count: number;
  noun: string;
  nounPlural: string;
  onConfirm: () => void;
}

export function BulkDeleteButton({
  count,
  noun,
  nounPlural,
  onConfirm,
}: BulkDeleteButtonProps): React.ReactNode {
  const [confirming, setConfirming] = useState(false);
  const unit = count === 1 ? noun : nounPlural;

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-md border px-3 py-1 text-sm transition-transform hover:bg-accent active:scale-[0.96]"
      >
        Excluir
      </button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Excluir ${count} ${unit}?`}
        description={"Isso não pode ser desfeito e remove os registros para todos da equipe."}
        confirmLabel={`Excluir ${nounPlural}`}
        destructive
        onConfirm={onConfirm}
      />
    </>
  );
}
