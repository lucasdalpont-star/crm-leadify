"use client";
import type React from "react";
import { useState } from "react";
import { BulkActivityDialog } from "./BulkActivityDialog";
import type { BulkActivityTarget } from "./bulkActivityCopy";

export function useBulkActivityDialog(
  target: BulkActivityTarget,
  onCreated: (() => void) | undefined,
): {
  handlerFor: (ids: string[]) => (() => void) | undefined;
  dialog: React.ReactNode;
} {
  const [ids, setIds] = useState<string[] | null>(null);
  return {
    handlerFor: (selected) => (onCreated === undefined ? undefined : () => setIds(selected)),
    dialog:
      ids === null || onCreated === undefined ? null : (
        <BulkActivityDialog
          target={target}
          ids={ids}
          onClose={() => setIds(null)}
          onCreated={onCreated}
        />
      ),
  };
}
