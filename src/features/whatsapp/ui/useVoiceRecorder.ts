"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectRecorderMimeType, voiceFileName } from "./recorder";
import { WA_STRINGS } from "./strings";

export type RecorderPhase = "idle" | "recording";

const TICK_MS = 250;

function microphoneAvailable(): boolean {
  const devices = (navigator as { mediaDevices?: MediaDevices }).mediaDevices;
  return typeof devices?.getUserMedia === "function";
}

export function useVoiceRecorder(onRecorded: (file: File) => void): {
  phase: RecorderPhase;
  seconds: number;
  error: string | null;
  supported: boolean;
  start: () => Promise<void>;
  stop: () => void;
  cancel: () => void;
} {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const discard = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const supported =
    typeof navigator !== "undefined" && microphoneAvailable() && detectRecorderMimeType() !== null;

  const release = useCallback(() => {
    if (timer.current !== null) clearInterval(timer.current);
    timer.current = null;
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
    recorder.current = null;
  }, []);

  useEffect(
    () => () => {
      discard.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
    },
    [release],
  );

  const start = useCallback(async () => {
    const mimeType = detectRecorderMimeType();
    if (mimeType === null || !microphoneAvailable()) {
      setError(WA_STRINGS.micUnavailable);
      return;
    }
    setError(null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = media;
      const instance = new MediaRecorder(media, { mimeType });
      chunks.current = [];
      discard.current = false;
      instance.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      instance.onstop = () => {
        const wasDiscarded = discard.current;
        const type = instance.mimeType === "" ? mimeType : instance.mimeType;
        const blob = new Blob(chunks.current, { type });
        release();
        setPhase("idle");
        setSeconds(0);
        if (wasDiscarded || blob.size === 0) return;
        onRecorded(new File([blob], voiceFileName(type), { type }));
      };
      instance.onerror = () => {
        discard.current = true;
        setError(WA_STRINGS.recordFailed);
      };
      recorder.current = instance;
      startedAt.current = Date.now();
      instance.start();
      setPhase("recording");
      setSeconds(0);
      timer.current = setInterval(
        () => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)),
        TICK_MS,
      );
    } catch (e) {
      release();
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setError(denied ? WA_STRINGS.micDenied : WA_STRINGS.recordFailed);
    }
  }, [onRecorded, release]);

  const stop = useCallback(() => {
    discard.current = false;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const cancel = useCallback(() => {
    discard.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
    else release();
  }, [release]);

  return { phase, seconds, error, supported, start, stop, cancel };
}
