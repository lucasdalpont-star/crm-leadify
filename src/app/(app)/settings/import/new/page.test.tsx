// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const granted = vi.hoisted(() => ({ actions: new Set<string>() }));

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/features/permissions/can", () => ({
  can: vi.fn((_actor: unknown, action: string) => granted.actions.has(action)),
}));
vi.mock("@/server/trpc/context", () => ({
  createContext: vi.fn(() => Promise.resolve({ actor: { id: "actor-1" } })),
}));
const PIPELINE_ID = "11111111-1111-4111-8111-111111111111";
vi.mock("@/server/trpc/root", () => ({
  createCaller: vi.fn(() => ({
    pipeline: {
      list: vi.fn(() =>
        Promise.resolve([
          { id: PIPELINE_ID, name: "Prospecção", stages: [{ id: "s1", name: "Novo" }] },
        ]),
      ),
    },
  })),
}));
vi.mock("@/features/custom-fields/defsRepo", () => ({
  listDefs: vi.fn(() => Promise.resolve([])),
}));
vi.mock("@/features/custom-fields/hiddenBuiltinsRepo", () => ({
  listHiddenBuiltins: vi.fn(() =>
    Promise.resolve({
      person: new Set(),
      organization: new Set(),
      deal: new Set(),
      activity: new Set(),
      lead: new Set(),
    }),
  ),
}));
vi.mock("../ImportWizard", () => ({
  ImportWizard: (props: {
    canCreateFields?: boolean;
    initialTarget?: string | null;
    initialPipelineId?: string | null;
  }) => (
    <div>
      <p>{props.canCreateFields === true ? "may create fields" : "may not create fields"}</p>
      <p data-testid="seed">{`${props.initialTarget ?? "none"}|${props.initialPipelineId ?? "none"}`}</p>
    </div>
  ),
}));

afterEach(cleanup);

it("lets the wizard create fields for a user who manages data fields", async () => {
  granted.actions = new Set(["data.import", "metadata.manage"]);
  const { default: NewImportPage } = await import("./page");
  render(await NewImportPage({ searchParams: Promise.resolve({}) }));
  expect(screen.getByText("may create fields")).toBeTruthy();
});

it("keeps field creation out of the wizard for a user who only imports", async () => {
  granted.actions = new Set(["data.import"]);
  const { default: NewImportPage } = await import("./page");
  render(await NewImportPage({ searchParams: Promise.resolve({}) }));
  expect(screen.getByText("may not create fields")).toBeTruthy();
});

it("opens the wizard on the target and pipeline named in the link", async () => {
  granted.actions = new Set(["data.import"]);
  const { default: NewImportPage } = await import("./page");
  render(
    await NewImportPage({
      searchParams: Promise.resolve({ alvo: "negocios", funil: PIPELINE_ID }),
    }),
  );
  expect(screen.getByTestId("seed").textContent).toBe(`deal|${PIPELINE_ID}`);
});

it("ignores a pipeline that does not exist and an unknown target", async () => {
  granted.actions = new Set(["data.import"]);
  const { default: NewImportPage } = await import("./page");
  render(
    await NewImportPage({
      searchParams: Promise.resolve({
        alvo: "xyz",
        funil: "22222222-2222-4222-8222-222222222222",
      }),
    }),
  );
  expect(screen.getByTestId("seed").textContent).toBe("none|none");
});
