"use client";

import { useCallback, useMemo, useState } from "react";
import type { WhatsAppMessagePage, WhatsAppMessageRow } from "../types";
import { mergeMessages } from "./mergeMessages";

interface OlderState {
  messages: WhatsAppMessageRow[];
  cursor: string | null;
  exhausted: boolean;
  loading: boolean;
  failed: boolean;
}

const INITIAL: OlderState = {
  messages: [],
  cursor: null,
  exhausted: false,
  loading: false,
  failed: false,
};

export function useOlderMessages(
  latest: { messages: WhatsAppMessageRow[]; nextCursor: string | null } | undefined,
  fetchPage: (cursor: string) => Promise<WhatsAppMessagePage>,
): {
  messages: WhatsAppMessageRow[];
  canLoadOlder: boolean;
  loadOlder: () => void;
  loading: boolean;
  failed: boolean;
} {
  const [state, setState] = useState<OlderState>(INITIAL);
  const cursor = state.cursor ?? latest?.nextCursor ?? null;
  const canLoadOlder = !state.exhausted && cursor !== null;
  const loadOlder = useCallback(() => {
    if (cursor === null || state.loading) return;
    setState((s) => ({ ...s, loading: true, failed: false }));
    fetchPage(cursor).then(
      (page) =>
        setState((s) => ({
          messages: mergeMessages(s.messages, page.messages),
          cursor: page.nextCursor,
          exhausted: page.nextCursor === null,
          loading: false,
          failed: false,
        })),
      () => setState((s) => ({ ...s, loading: false, failed: true })),
    );
  }, [cursor, state.loading, fetchPage]);
  const messages = useMemo(
    () => mergeMessages(state.messages, latest?.messages ?? []),
    [state.messages, latest?.messages],
  );
  return { messages, canLoadOlder, loadOlder, loading: state.loading, failed: state.failed };
}
