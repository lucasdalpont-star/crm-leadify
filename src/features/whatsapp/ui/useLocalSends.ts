"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readCsrfToken } from "@/utils/csrfCookie";
import type { WhatsAppMessageRow, WhatsAppQuotedMessage } from "../types";
import { postWhatsAppMessage, type SendPayload } from "./sendClient";

export type LocalSendStatus = "sending" | "failed";

export interface LocalSend {
  localId: string;
  payload: SendPayload;
  quoted: WhatsAppQuotedMessage | null;
  status: LocalSendStatus;
  error: string | null;
  createdAt: string;
  previewUrl: string | null;
}

export function localRow(send: LocalSend): WhatsAppMessageRow {
  const file = send.payload.file;
  return {
    id: send.localId,
    waMessageId: send.localId,
    direction: "outbound",
    type: send.payload.kind,
    text: send.payload.text,
    media:
      file === null || send.previewUrl === null
        ? null
        : {
            url: send.previewUrl,
            mime: file.type === "" ? null : file.type,
            name: file.name,
            sizeBytes: file.size,
            seconds: null,
          },
    mediaFailed: false,
    latitude: null,
    longitude: null,
    quoted: send.quoted,
    reactions: [],
    status: send.status === "failed" ? "failed" : "pending",
    error: send.error,
    sentAt: send.createdAt,
    sentByUserId: null,
    sentByName: null,
    editedAt: null,
    deleted: false,
  };
}

let counter = 0;

export function useLocalSends(onSettled: () => Promise<unknown>): {
  sends: LocalSend[];
  send: (payload: SendPayload, quoted: WhatsAppQuotedMessage | null) => void;
  retry: (localId: string) => void;
  discard: (localId: string) => void;
} {
  const [sends, setSends] = useState<LocalSend[]>([]);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const tracked = urls.current;
    return () => {
      for (const url of tracked) URL.revokeObjectURL(url);
    };
  }, []);

  const drop = useCallback((localId: string) => {
    setSends((list) => {
      const target = list.find((s) => s.localId === localId);
      if (target?.previewUrl != null) {
        URL.revokeObjectURL(target.previewUrl);
        urls.current.delete(target.previewUrl);
      }
      return list.filter((s) => s.localId !== localId);
    });
  }, []);

  const run = useCallback(
    async (item: LocalSend) => {
      const outcome = await postWhatsAppMessage(item.payload, readCsrfToken());
      if (outcome.ok) {
        await onSettled();
        drop(item.localId);
        return;
      }
      setSends((list) =>
        list.map((s) =>
          s.localId === item.localId ? { ...s, status: "failed", error: outcome.message } : s,
        ),
      );
    },
    [onSettled, drop],
  );

  const send = useCallback(
    (payload: SendPayload, quoted: WhatsAppQuotedMessage | null) => {
      counter += 1;
      const previewUrl = payload.file === null ? null : URL.createObjectURL(payload.file);
      if (previewUrl !== null) urls.current.add(previewUrl);
      const item: LocalSend = {
        localId: `local-${counter}`,
        payload,
        quoted,
        status: "sending",
        error: null,
        createdAt: new Date().toISOString(),
        previewUrl,
      };
      setSends((list) => [...list, item]);
      void run(item);
    },
    [run],
  );

  const retry = useCallback(
    (localId: string) => {
      const item = sends.find((s) => s.localId === localId);
      if (item === undefined) return;
      const next: LocalSend = { ...item, status: "sending", error: null };
      setSends((list) => list.map((s) => (s.localId === localId ? next : s)));
      void run(next);
    },
    [sends, run],
  );

  return { sends, send, retry, discard: drop };
}
