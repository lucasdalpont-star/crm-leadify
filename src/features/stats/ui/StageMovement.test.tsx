// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { STRINGS } from "@/constants/strings";
import { StageMovementWidget } from "./widgets";

afterEach(cleanup);

const row = (pipeline: string, name: string, entered: number) => ({
  stageId: `${pipeline}-${name}`,
  name,
  pipelineId: pipeline,
  pipelineName: `Funil ${pipeline}`,
  entered,
});

it("lists every stage of the pipelines that moved, and hides the idle ones", () => {
  render(
    <StageMovementWidget
      data={[row("1", "Contato", 2), row("1", "Reunião", 0), row("2", "Ignorada", 0)]}
    />,
  );
  expect(screen.getByText("Contato")).toBeInTheDocument();
  expect(screen.getByText("Reunião")).toBeInTheDocument();
  expect(screen.queryByText("Ignorada")).not.toBeInTheDocument();
  expect(screen.queryByText("Funil 1")).not.toBeInTheDocument();
});

it("names the pipelines when more than one moved", () => {
  render(<StageMovementWidget data={[row("1", "A", 1), row("2", "B", 1)]} />);
  expect(screen.getByText("Funil 1")).toBeInTheDocument();
  expect(screen.getByText("Funil 2")).toBeInTheDocument();
});

it("says so when nothing entered a stage", () => {
  render(<StageMovementWidget data={[row("1", "A", 0)]} />);
  expect(screen.getByText(STRINGS.dashboard.emptyStageMovement)).toBeInTheDocument();
});
