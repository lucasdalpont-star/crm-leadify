import type { ImportTarget } from "./wizardState";

export const IMPORT_WIZARD_PATH = "/settings/import/new";

const TARGET_PARAMS = {
  negocios: "deal",
  leads: "lead",
  pessoas: "person",
  organizacoes: "organization",
} as const satisfies Record<string, ImportTarget>;

type TargetParam = keyof typeof TARGET_PARAMS;

const PARAM_BY_TARGET: Partial<Record<ImportTarget, TargetParam>> = {
  deal: "negocios",
  lead: "leads",
  person: "pessoas",
  organization: "organizacoes",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface WizardSeedParams {
  target: ImportTarget | null;
  pipelineId: string | null;
}

type RawParam = string | string[] | undefined;

function firstOf(value: RawParam): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return first === undefined || first === "" ? null : first;
}

export function parseWizardParams(raw: { alvo?: RawParam; funil?: RawParam }): WizardSeedParams {
  const alvo = firstOf(raw.alvo);
  const funil = firstOf(raw.funil);
  const target =
    alvo !== null && Object.hasOwn(TARGET_PARAMS, alvo) ? TARGET_PARAMS[alvo as TargetParam] : null;
  return { target, pipelineId: funil !== null && UUID.test(funil) ? funil : null };
}

export function importWizardHref(target: ImportTarget, pipelineId?: string): string {
  const alvo = PARAM_BY_TARGET[target];
  if (alvo === undefined) return IMPORT_WIZARD_PATH;
  const query = new URLSearchParams({ alvo });
  if (pipelineId !== undefined && target === "deal") query.set("funil", pipelineId);
  return `${IMPORT_WIZARD_PATH}?${query.toString()}`;
}
