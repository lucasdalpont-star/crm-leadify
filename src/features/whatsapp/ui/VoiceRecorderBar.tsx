"use client";

import { Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatDuration } from "./format";
import { WA_STRINGS } from "./strings";

export function VoiceRecorderBar({
  seconds,
  onCancel,
  onSend,
}: {
  seconds: number;
  onCancel: () => void;
  onSend: () => void;
}): React.ReactNode {
  return (
    <div className="flex items-center gap-2 p-2">
      <Button
        variant="ghost"
        size="sm"
        className="h-9 w-9 px-0"
        aria-label={WA_STRINGS.cancelRecording}
        onClick={onCancel}
      >
        <Trash2 aria-hidden="true" className="h-5 w-5" />
      </Button>
      <p
        role="timer"
        aria-label={WA_STRINGS.recording}
        className="flex flex-1 items-center gap-2 text-sm"
      >
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive motion-reduce:animate-none"
        />
        <span className="tabular-nums">{formatDuration(seconds)}</span>
        <span className="text-muted-foreground">{WA_STRINGS.recording}</span>
      </p>
      <Button size="sm" className="h-9" onClick={onSend} aria-label={WA_STRINGS.sendRecording}>
        <Send aria-hidden="true" className="h-4 w-4" />
        {WA_STRINGS.send}
      </Button>
    </div>
  );
}
