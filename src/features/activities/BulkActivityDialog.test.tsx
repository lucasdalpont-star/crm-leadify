// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
  global.ResizeObserver = class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const { bulkCreateActivitiesAction } = vi.hoisted(() => ({ bulkCreateActivitiesAction: vi.fn() }));
vi.mock("./bulkCreateAction", () => ({ bulkCreateActivitiesAction }));
vi.mock("@/utils/csrfCookie", () => ({ readCsrfToken: () => "csrf" }));
vi.mock("@/features/email/composer/RichTextBodyLazy", () => ({ RichTextBody: () => null }));
vi.mock("@/lib/trpc-client", () => ({
  trpc: {
    useUtils: () => ({
      activities: {
        dayLoad: { invalidate: () => Promise.resolve() },
        listRows: { invalidate: () => Promise.resolve() },
      },
    }),
    activities: {
      listTypes: { useQuery: () => ({ data: [{ id: "t1", key: "call", name: "Ligação" }] }) },
      dayLoad: { useQuery: () => ({ data: undefined }) },
    },
    identity: { assignableUsers: { useQuery: () => ({ data: [{ id: "u1", name: "Ana" }] }) } },
  },
}));

import { BulkActivityDialog } from "./BulkActivityDialog";

function open() {
  const onClose = vi.fn();
  const onCreated = vi.fn();
  render(
    <BulkActivityDialog target="deal" ids={["d1", "d2"]} onClose={onClose} onCreated={onCreated} />,
  );
  return { onClose, onCreated };
}

it("sends a single request on double click and reports created and failed", async () => {
  let resolve: (v: unknown) => void = () => {};
  bulkCreateActivitiesAction.mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  const { onCreated } = open();
  expect(screen.getByLabelText("Responsável")).toHaveTextContent("Responsável de cada negócio");

  const save = screen.getByRole("button", { name: "Criar 2 atividades" });
  fireEvent.click(save);
  fireEvent.click(save);
  expect(bulkCreateActivitiesAction).toHaveBeenCalledTimes(1);
  expect(bulkCreateActivitiesAction.mock.calls[0]?.[0]).toMatchObject({
    target: "deal",
    ids: ["d1", "d2"],
    assigneeId: null,
    activity: { typeId: "t1", subject: "Ligação", allDay: true },
  });

  resolve({ ok: true, created: 1, failures: [{ id: "d2", errorId: "E_DEAL_006" }] });
  expect(await screen.findByText("1 atividade criada.")).toBeInTheDocument();
  expect(screen.getByText("1 falhou.")).toBeInTheDocument();
  expect(screen.getByText("1: negócio arquivado")).toBeInTheDocument();
  expect(onCreated).toHaveBeenCalledTimes(1);
});

it("keeps the form open with a message when the whole batch is refused", async () => {
  bulkCreateActivitiesAction.mockResolvedValue({ ok: false, error: { id: "E_ACTIVITY_008" } });
  const { onCreated } = open();
  fireEvent.click(screen.getByRole("button", { name: "Criar 2 atividades" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("E_ACTIVITY_008");
  expect(onCreated).not.toHaveBeenCalled();
});
