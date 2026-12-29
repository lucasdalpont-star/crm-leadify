// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
const fetchFeed = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/trpc-client", () => {
  const utils = { notifications: { feed: { fetch: fetchFeed } } };
  return { trpc: { useUtils: () => utils } };
});

import { useEmailOpenAlert } from "./useEmailOpenAlert";

const tones = vi.fn();

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  resume = () => Promise.resolve();
  createOscillator = () => ({
    type: "sine",
    frequency: { setValueAtTime: () => undefined },
    connect: () => undefined,
    start: tones,
    stop: () => undefined,
  });
  createGain = () => ({
    gain: {
      setValueAtTime: () => undefined,
      linearRampToValueAtTime: () => undefined,
      exponentialRampToValueAtTime: () => undefined,
    },
    connect: () => undefined,
  });
}

const item = {
  id: "n1",
  type: "email_open",
  entityType: "deal",
  entityId: "d1",
  readAt: null,
  payload: { threadId: "t1", contactName: "Ana", dealTitle: "Clinica Sorriso" },
};

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  fetchFeed.mockResolvedValue([item]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function alert(times = 1) {
  const view = renderHook(() => useEmailOpenAlert());
  act(() => {
    window.dispatchEvent(new Event("pointerdown"));
  });
  for (let i = 0; i < times; i++) await act(() => view.result.current("n1"));
}

describe("useEmailOpenAlert", () => {
  it("shows who opened, links to the deal and plays a sound", async () => {
    await alert();

    await waitFor(() => expect(tones).toHaveBeenCalled());
    const [title, options] = toast.mock.calls[0] as [
      string,
      { description: string; action: { label: string; onClick: () => void } },
    ];
    expect(title).toBe("E-mail aberto");
    expect(options.description).toBe("Ana abriu o e-mail · Clinica Sorriso");
    expect(options.action.label).toBe("Abrir negócio");
    options.action.onClick();
    expect(push).toHaveBeenCalledWith("/deals/d1");
  });

  it("rings only once for the same notification, also across tabs", async () => {
    await alert(2);

    await waitFor(() => expect(tones).toHaveBeenCalled());
    expect(tones).toHaveBeenCalledTimes(2);
  });

  it("stays silent when the person turned the in-app notice off", async () => {
    fetchFeed.mockResolvedValue([]);

    await alert();

    expect(toast).not.toHaveBeenCalled();
    expect(tones).not.toHaveBeenCalled();
  });
});
