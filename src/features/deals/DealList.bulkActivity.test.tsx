// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DealListBulkBar } from "./DealListBulkBar";

afterEach(cleanup);

it("labels the selection in Portuguese and offers to add an activity", () => {
  const onAddActivity = vi.fn();
  render(
    <DealListBulkBar
      count={2}
      stages={[]}
      onConfirmStage={vi.fn()}
      onAddActivity={onAddActivity}
    />,
  );
  expect(screen.getByText("2 selecionados")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Adicionar atividade" }));
  expect(onAddActivity).toHaveBeenCalled();
});

it("offers no activity button when the list does not allow it", () => {
  render(<DealListBulkBar count={1} stages={[]} onConfirmStage={vi.fn()} />);
  expect(screen.getByText("1 selecionado")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Adicionar atividade" })).not.toBeInTheDocument();
});
