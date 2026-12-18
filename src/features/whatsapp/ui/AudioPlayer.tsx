"use client";

import { Mic, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatDuration } from "./format";
import { WA_STRINGS } from "./strings";

export const PLAYBACK_RATES = [1, 1.5, 2] as const;
const SEEK_STEP_SECONDS = 5;

export function nextRate(current: number): number {
  const index = (PLAYBACK_RATES as readonly number[]).indexOf(current);
  return PLAYBACK_RATES[(index + 1) % PLAYBACK_RATES.length] ?? 1;
}

export function rateLabel(rate: number): string {
  return `${String(rate).replace(".", ",")}x`;
}

export function AudioPlayer({
  src,
  seconds,
  voice,
  outbound,
  downloadName,
}: {
  src: string;
  seconds: number | null;
  voice: boolean;
  outbound: boolean;
  downloadName: string | null;
}): React.ReactNode {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(seconds ?? 0);
  const [rate, setRate] = useState<number>(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio !== null) audio.playbackRate = rate;
  }, [rate]);

  function toggle(): void {
    const audio = audioRef.current;
    if (audio === null) return;
    if (audio.paused) void audio.play().catch(() => setFailed(true));
    else audio.pause();
  }

  function seekTo(value: number): void {
    const audio = audioRef.current;
    if (audio === null || duration <= 0) return;
    const next = Math.min(duration, Math.max(0, value));
    audio.currentTime = next;
    setCurrent(next);
  }

  function onKeyDown(event: React.KeyboardEvent): void {
    if (event.key === "ArrowRight") seekTo(current + SEEK_STEP_SECONDS);
    else if (event.key === "ArrowLeft") seekTo(current - SEEK_STEP_SECONDS);
    else return;
    event.preventDefault();
  }

  function onPointer(event: React.PointerEvent<HTMLDivElement>): void {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    seekTo(((event.clientX - box.left) / box.width) * duration);
  }

  if (failed)
    return (
      <p className="text-xs">
        {WA_STRINGS.mediaLoadError}{" "}
        <a href={src} download={downloadName ?? undefined} className="font-semibold underline">
          {WA_STRINGS.download}
        </a>
      </p>
    );

  const progress = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;
  return (
    <div className="flex w-64 max-w-full items-center gap-2">
      {/* biome-ignore lint/a11y/useMediaCaption: voice and audio messages have no caption track */}
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrent(0);
        }}
        onError={() => setFailed(true)}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value) && value > 0) setDuration(value);
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? WA_STRINGS.pause : WA_STRINGS.play}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background/80 text-foreground hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {playing ? (
          <Pause aria-hidden="true" className="h-4 w-4" />
        ) : (
          <Play aria-hidden="true" className="h-4 w-4" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={0}
          aria-label={WA_STRINGS.seek}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={`${formatDuration(current)} de ${formatDuration(duration)}`}
          onKeyDown={onKeyDown}
          onPointerDown={onPointer}
          className="relative h-5 cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-foreground/20" />
          <div
            className={cn(
              "absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full",
              outbound ? "bg-foreground/70" : "bg-primary",
            )}
            style={{ width: `${progress}%` }}
          />
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
            style={{ left: `${progress}%` }}
          />
        </div>
        <p className="text-xs tabular-nums opacity-80">
          {formatDuration(playing || current > 0 ? current : duration)}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setRate((r) => nextRate(r))}
        aria-label={WA_STRINGS.playbackSpeed(rateLabel(rate))}
        className="h-7 min-w-9 rounded-full bg-background/80 px-2 text-xs font-semibold tabular-nums hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {rateLabel(rate)}
      </button>
      {voice && <Mic aria-hidden="true" className="h-4 w-4 shrink-0 opacity-60" />}
    </div>
  );
}
