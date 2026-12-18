"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { trpc } from "@/lib/trpc-client";
import { WA_STRINGS } from "./strings";
import { useWhatsAppInvalidate } from "./useWhatsAppInvalidate";

export function CreateDealDialog({
  open,
  onOpenChange,
  conversationId,
  suggestedTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string;
  suggestedTitle: string;
}): React.ReactNode {
  const pipelinesQ = trpc.pipeline.list.useQuery(undefined, { enabled: open });
  const invalidate = useWhatsAppInvalidate();
  const pipelines = pipelinesQ.data ?? [];
  const [pipelineId, setPipelineId] = useState("");
  const [stageId, setStageId] = useState("");
  const [title, setTitle] = useState("");
  const activePipelineId = pipelineId !== "" ? pipelineId : (pipelines[0]?.id ?? "");
  const stages = pipelines.find((p) => p.id === activePipelineId)?.stages ?? [];
  const activeStageId = stages.some((s) => s.id === stageId) ? stageId : (stages[0]?.id ?? "");

  const create = trpc.whatsapp.createDealFromConversation.useMutation({
    onSuccess: async () => {
      await invalidate();
      onOpenChange(false);
      setTitle("");
    },
    onError: () => {
      toast.error(WA_STRINGS.actionFailed);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{WA_STRINGS.createDealTitle}</DialogTitle>
          <DialogDescription>{WA_STRINGS.createDealDescription}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1 text-sm">
            <span>{WA_STRINGS.pipeline}</span>
            <Select
              ariaLabel={WA_STRINGS.pipeline}
              value={activePipelineId}
              onChange={(value) => {
                setPipelineId(value);
                setStageId("");
              }}
              options={pipelines.map((p) => ({ value: p.id, label: p.name }))}
              disabled={pipelinesQ.isPending}
            />
          </div>
          <div className="space-y-1 text-sm">
            <span>{WA_STRINGS.stage}</span>
            <Select
              ariaLabel={WA_STRINGS.stage}
              value={activeStageId}
              onChange={setStageId}
              options={stages.map((s) => ({ value: s.id, label: s.name }))}
              disabled={stages.length === 0}
            />
          </div>
          <div className="space-y-1 text-sm">
            <span>{WA_STRINGS.dealTitle}</span>
            <Input
              aria-label={WA_STRINGS.dealTitle}
              value={title}
              maxLength={255}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={suggestedTitle === "" ? WA_STRINGS.dealTitlePlaceholder : suggestedTitle}
            />
          </div>
          {pipelinesQ.isError && (
            <p role="alert" className="text-xs text-destructive">
              {WA_STRINGS.loadFailed}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
            {WA_STRINGS.cancel}
          </Button>
          <Button
            disabled={create.isPending || activePipelineId === "" || activeStageId === ""}
            onClick={() =>
              create.mutate({
                conversationId,
                pipelineId: activePipelineId,
                stageId: activeStageId,
                title: title.trim() === "" ? undefined : title.trim(),
              })
            }
          >
            {create.isPending ? WA_STRINGS.creating : WA_STRINGS.createDealConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
