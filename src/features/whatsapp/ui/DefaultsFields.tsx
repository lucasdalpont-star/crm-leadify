"use client";

import { Select } from "@/components/ui/Select";
import { trpc } from "@/lib/trpc-client";
import { WA_STRINGS } from "./strings";

export interface DefaultsValue {
  pipelineId: string;
  stageId: string;
  ownerId: string;
}

export const EMPTY_DEFAULTS: DefaultsValue = { pipelineId: "", stageId: "", ownerId: "" };

export function defaultsPayload(value: DefaultsValue): {
  defaultPipelineId: string | null;
  defaultStageId: string | null;
  defaultOwnerUserId: string | null;
} {
  const funnel = value.pipelineId !== "" && value.stageId !== "";
  return {
    defaultPipelineId: funnel ? value.pipelineId : null,
    defaultStageId: funnel ? value.stageId : null,
    defaultOwnerUserId: funnel && value.ownerId !== "" ? value.ownerId : null,
  };
}

export function DefaultsFields({
  value,
  onChange,
  users,
}: {
  value: DefaultsValue;
  onChange: (next: DefaultsValue) => void;
  users: { id: string; name: string }[];
}): React.ReactNode {
  const pipelines = trpc.pipeline.list.useQuery().data ?? [];
  const stages = pipelines.find((p) => p.id === value.pipelineId)?.stages ?? [];
  const none = { value: "", label: WA_STRINGS.settings.none };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{WA_STRINGS.settings.defaultsHelp}</p>
      <div className="space-y-1 text-sm">
        <span>{WA_STRINGS.settings.pipelineLabel}</span>
        <Select
          ariaLabel={WA_STRINGS.settings.pipelineLabel}
          value={value.pipelineId}
          onChange={(pipelineId) =>
            onChange({
              ...value,
              pipelineId,
              stageId: pipelines.find((p) => p.id === pipelineId)?.stages[0]?.id ?? "",
            })
          }
          options={[none, ...pipelines.map((p) => ({ value: p.id, label: p.name }))]}
        />
      </div>
      {value.pipelineId !== "" && (
        <>
          <div className="space-y-1 text-sm">
            <span>{WA_STRINGS.settings.stageLabel}</span>
            <Select
              ariaLabel={WA_STRINGS.settings.stageLabel}
              value={value.stageId}
              onChange={(stageId) => onChange({ ...value, stageId })}
              options={stages.map((s) => ({ value: s.id, label: s.name }))}
            />
          </div>
          <div className="space-y-1 text-sm">
            <span>{WA_STRINGS.settings.ownerLabel}</span>
            <Select
              ariaLabel={WA_STRINGS.settings.ownerLabel}
              value={value.ownerId}
              onChange={(ownerId) => onChange({ ...value, ownerId })}
              options={[none, ...users.map((u) => ({ value: u.id, label: u.name }))]}
            />
          </div>
        </>
      )}
    </div>
  );
}
