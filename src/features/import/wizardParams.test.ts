import { describe, expect, it } from "vitest";
import { mappingEntityErrors } from "./schemas";
import { importWizardHref, parseWizardParams } from "./wizardParams";
import { buildColumnMapping, initialWizardState } from "./wizardState";

const ID = "11111111-1111-4111-8111-111111111111";

describe("wizard link parameters", () => {
  it("reads the target and the pipeline", () => {
    expect(parseWizardParams({ alvo: "negocios", funil: ID })).toEqual({
      target: "deal",
      pipelineId: ID,
    });
    expect(parseWizardParams({ alvo: "leads" }).target).toBe("lead");
    expect(parseWizardParams({ alvo: "pessoas" }).target).toBe("person");
    expect(parseWizardParams({ alvo: "organizacoes" }).target).toBe("organization");
  });

  it("ignores unknown targets and malformed pipeline ids", () => {
    expect(parseWizardParams({ alvo: "toString", funil: "abc" })).toEqual({
      target: null,
      pipelineId: null,
    });
    expect(parseWizardParams({})).toEqual({ target: null, pipelineId: null });
  });

  it("takes the first value of a repeated parameter", () => {
    expect(parseWizardParams({ alvo: ["leads", "pessoas"] }).target).toBe("lead");
  });

  it("builds links the page reads back", () => {
    expect(importWizardHref("deal", ID)).toBe(`/settings/import/new?alvo=negocios&funil=${ID}`);
    expect(importWizardHref("lead")).toBe("/settings/import/new?alvo=leads");
    expect(importWizardHref("person", ID)).toBe("/settings/import/new?alvo=pessoas");
    expect(importWizardHref("activity")).toBe("/settings/import/new");
  });

  it("starts the wizard on the chosen target and pipeline", () => {
    const state = initialWizardState({ target: "deal", pipelineId: ID });
    expect(state.target).toBe("deal");
    expect(state.defaultPipelineId).toBe(ID);
    expect(initialWizardState().target).toBe("organization");
  });
});

describe("default placement in the mapping", () => {
  it("is sent for a CSV deal import", () => {
    const state = { ...initialWizardState({ target: "deal", pipelineId: ID }), defaultStageId: ID };
    const options = buildColumnMapping(state).options;
    expect(options.defaultPipelineId).toBe(ID);
    expect(options.defaultStageId).toBe(ID);
    expect(mappingEntityErrors(buildColumnMapping(state), "deal", "csv")).toEqual([]);
  });

  it("is left out for any other target", () => {
    const state = initialWizardState({ target: "lead", pipelineId: ID });
    expect(buildColumnMapping(state).options.defaultPipelineId).toBeUndefined();
  });

  it("is refused by the server for a target without a funnel", () => {
    const mapping = {
      dedupMode: "skip",
      columns: {},
      options: { rowNoteFromUnmapped: false, createMissingStages: false, defaultPipelineId: ID },
    };
    expect(mappingEntityErrors(mapping, "person", "csv")).toHaveLength(1);
  });
});
