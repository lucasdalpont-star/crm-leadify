// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ImportListButton } from "@/features/import/ImportListButton";
import { initialWizardState, wizardReducer } from "@/features/import/wizardState";
import { PlacementOptions } from "./PlacementOptions";
import { TemplateDownload } from "./TemplateDownload";

afterEach(cleanup);

const PIPELINE_ID = "11111111-1111-4111-8111-111111111111";

it("links to the wizard with the target and the current pipeline", () => {
  render(<ImportListButton target="deal" pipelineId={PIPELINE_ID} />);
  const link = screen.getByRole("link", { name: /Importar lista/ });
  expect(link.getAttribute("href")).toBe(`/settings/import/new?alvo=negocios&funil=${PIPELINE_ID}`);
});

it("links the other lists to their own target", () => {
  render(<ImportListButton target="person" />);
  expect(screen.getByRole("link", { name: /Importar lista/ }).getAttribute("href")).toBe(
    "/settings/import/new?alvo=pessoas",
  );
});

it("offers the spreadsheet template and explains its columns", () => {
  render(<TemplateDownload target="deal" />);
  expect(screen.getByRole("button", { name: /Baixar modelo de planilha/ })).toBeInTheDocument();
  expect(screen.getByText("Funil")).toBeInTheDocument();
  expect(screen.getByText(/campos personalizados/)).toBeInTheDocument();
});

it("downloads the template as a CSV file", () => {
  const create = vi.fn(() => "blob:modelo");
  const revoke = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(<TemplateDownload target="lead" />);
  fireEvent.click(screen.getByRole("button", { name: /Baixar modelo de planilha/ }));
  expect(create).toHaveBeenCalledTimes(1);
  expect(click).toHaveBeenCalledTimes(1);
  expect(revoke).toHaveBeenCalledWith("blob:modelo");
  click.mockRestore();
  vi.unstubAllGlobals();
});

it("offers no template for an activity import", () => {
  const { container } = render(<TemplateDownload target="activity" />);
  expect(container).toBeEmptyDOMElement();
});

it("lets the user pick the destination pipeline and stage", () => {
  const dispatch = vi.fn();
  const state = { ...initialWizardState({ target: "deal", pipelineId: PIPELINE_ID }) };
  render(
    <PlacementOptions
      state={state}
      dispatch={dispatch}
      pipelines={[
        { id: PIPELINE_ID, name: "Prospecção", stages: [{ id: "s1", name: "Lista fria" }] },
      ]}
    />,
  );
  expect(screen.getByText("Funil de destino")).toBeInTheDocument();
  expect(screen.getByText("Etapa de destino")).toBeInTheDocument();
  expect(screen.getByText("Prospecção")).toBeInTheDocument();
});

it("keeps the chosen placement in the wizard state and resets the stage with the pipeline", () => {
  const start = initialWizardState({ target: "deal", pipelineId: PIPELINE_ID });
  const staged = wizardReducer(start, {
    type: "setDefaultPlacement",
    pipelineId: PIPELINE_ID,
    stageId: "s1",
  });
  expect(staged.defaultStageId).toBe("s1");
  const moved = wizardReducer(staged, {
    type: "setDefaultPlacement",
    pipelineId: null,
    stageId: null,
  });
  expect(moved.defaultPipelineId).toBeNull();
});
