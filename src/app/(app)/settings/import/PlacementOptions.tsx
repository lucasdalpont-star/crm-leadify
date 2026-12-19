"use client";
import type { Dispatch } from "react";
import { Select } from "@/components/ui/Select";
import { STRINGS } from "@/constants/strings";
import type { WizardAction, WizardState } from "@/features/import/wizardState";

const IMP = STRINGS.settings.importer;

export interface PipelineChoice {
  id: string;
  name: string;
  stages: { id: string; name: string }[];
}

export interface PlacementOptionsProps {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  pipelines: readonly PipelineChoice[];
}

export function PlacementOptions({
  state,
  dispatch,
  pipelines,
}: PlacementOptionsProps): React.ReactNode {
  if (pipelines.length === 0) return null;
  const selected = pipelines.find((p) => p.id === state.defaultPipelineId);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">{IMP.placementTitle}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <span className="block text-xs text-muted-foreground">{IMP.placementPipeline}</span>
          <Select
            ariaLabel={IMP.placementPipeline}
            value={selected?.id ?? ""}
            onChange={(id) =>
              dispatch({
                type: "setDefaultPlacement",
                pipelineId: id === "" ? null : id,
                stageId: null,
              })
            }
            options={pipelines.map((p) => ({ value: p.id, label: p.name }))}
            placeholder={pipelines[0]?.name ?? ""}
          />
        </div>
        <div className="space-y-1">
          <span className="block text-xs text-muted-foreground">{IMP.placementStage}</span>
          <Select
            ariaLabel={IMP.placementStage}
            value={state.defaultStageId ?? ""}
            disabled={selected === undefined}
            onChange={(id) =>
              dispatch({
                type: "setDefaultPlacement",
                pipelineId: state.defaultPipelineId,
                stageId: id === "" ? null : id,
              })
            }
            options={[
              { value: "", label: IMP.placementFirstStage },
              ...(selected?.stages ?? []).map((s) => ({ value: s.id, label: s.name })),
            ]}
            placeholder={IMP.placementFirstStage}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{IMP.placementHint}</p>
      <p className="text-xs text-muted-foreground">{IMP.placementUnknownHint}</p>
    </fieldset>
  );
}
