"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { Select, type SelectOption } from "@/components/ui/Select";
import { BULK_ARCHIVE_DESCRIPTION, bulkArchiveTitle } from "./bulkArchiveCopy";
import { BULK_MOVE_DESCRIPTION, bulkMoveTitle } from "./bulkMoveCopy";

interface BulkBarStage {
  id: string;
  name: string;
}

interface DealListBulkBarProps {
  count: number;
  stages: BulkBarStage[];
  onConfirmStage: (toStageId: string) => Promise<void>;
  onConfirmArchive?: () => Promise<void>;
  onAddActivity?: () => void;
}

export function DealListBulkBar(props: DealListBulkBarProps): React.ReactNode {
  const { count, stages, onConfirmStage, onConfirmArchive, onAddActivity } = props;
  const [pendingStageId, setPendingStageId] = useState<string | null>(null);
  const [archivePending, setArchivePending] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const stageName = (id: string): string => stages.find((s) => s.id === id)?.name ?? "";

  return (
    <>
      <div
        role="toolbar"
        aria-label="Ações em massa"
        className="flex items-center gap-3 border-b bg-accent px-4 py-2"
      >
        <span className="text-sm font-medium tabular-nums text-accent-foreground">
          {count} {count === 1 ? "selecionado" : "selecionados"}
        </span>
        <Select
          ariaLabel="Mover para etapa"
          value=""
          onChange={(v) => setPendingStageId(v === "" ? null : v)}
          placeholder="Mover para etapa..."
          options={stages.map<SelectOption>((s) => ({ value: s.id, label: s.name }))}
        />
        {onAddActivity ? (
          <Button variant="outline" size="sm" onClick={onAddActivity}>
            Adicionar atividade
          </Button>
        ) : null}
        {onConfirmArchive ? (
          <Button
            variant="outline"
            size="sm"
            disabled={archiving}
            onClick={() => setArchivePending(true)}
          >
            Arquivar
          </Button>
        ) : null}
      </div>

      {pendingStageId !== null && (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setPendingStageId(null);
          }}
          title={bulkMoveTitle(count, stageName(pendingStageId))}
          description={BULK_MOVE_DESCRIPTION}
          confirmLabel="Mover negócios"
          onConfirm={() => {
            const toStageId = pendingStageId;
            setPendingStageId(null);
            void onConfirmStage(toStageId);
          }}
        />
      )}

      {archivePending && onConfirmArchive ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setArchivePending(false);
          }}
          title={bulkArchiveTitle(count)}
          description={BULK_ARCHIVE_DESCRIPTION}
          confirmLabel="Arquivar negócios"
          onConfirm={() => {
            setArchivePending(false);
            setArchiving(true);
            void onConfirmArchive().finally(() => setArchiving(false));
          }}
        />
      ) : null}
    </>
  );
}
