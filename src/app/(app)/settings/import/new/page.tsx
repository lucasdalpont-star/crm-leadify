import type { ReactNode } from "react";
import { STRINGS } from "@/constants/strings";
import { db } from "@/db/client";
import { listDefs } from "@/features/custom-fields/defsRepo";
import { listHiddenBuiltins } from "@/features/custom-fields/hiddenBuiltinsRepo";
import { parseWizardParams } from "@/features/import/wizardParams";
import { can } from "@/features/permissions/can";
import { createContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { ImportWizard } from "../ImportWizard";

export const metadata = { title: STRINGS.settings.importer.title };

export default async function NewImportPage({
  searchParams,
}: {
  searchParams: Promise<{ alvo?: string | string[]; funil?: string | string[] }>;
}): Promise<ReactNode> {
  const ctx = await createContext();
  const { actor } = ctx;
  if (actor === null) {
    return <p className="text-sm text-red-600">{STRINGS.settings.requiresAuth}</p>;
  }
  if (!can(actor, "data.import")) {
    return <p className="text-sm text-red-600">{STRINGS.settings.importer.requiresImport}</p>;
  }

  const seed = parseWizardParams(await searchParams);
  const pipelines = (await createCaller(ctx).pipeline.list()).map((p) => ({
    id: p.id,
    name: p.name,
    stages: p.stages.map((s) => ({ id: s.id, name: s.name })),
  }));
  const initialPipelineId = pipelines.some((p) => p.id === seed.pipelineId)
    ? seed.pipelineId
    : null;

  const signal = AbortSignal.timeout(5000);
  const personDefs = await listDefs(db, "person", {}, signal);
  const orgDefs = await listDefs(db, "organization", {}, signal);
  const dealDefs = await listDefs(db, "deal", {}, signal);
  const activityDefs = await listDefs(db, "activity", {}, signal);
  const leadDefs = await listDefs(db, "lead", {}, signal);
  const hidden = await listHiddenBuiltins(db, signal);
  const hiddenBuiltins = {
    person: [...hidden.person],
    organization: [...hidden.organization],
    deal: [...hidden.deal],
    activity: [...hidden.activity],
    lead: [...hidden.lead],
  };

  return (
    <ImportWizard
      personDefs={personDefs}
      orgDefs={orgDefs}
      dealDefs={dealDefs}
      activityDefs={activityDefs}
      leadDefs={leadDefs}
      hiddenBuiltins={hiddenBuiltins}
      canCreateFields={can(actor, "metadata.manage")}
      pipelines={pipelines}
      initialTarget={seed.target}
      initialPipelineId={initialPipelineId}
    />
  );
}
