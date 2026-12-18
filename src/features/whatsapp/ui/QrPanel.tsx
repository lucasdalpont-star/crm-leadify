"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { qrImageSrc, qrSecondsLeft } from "./qr";
import { WA_STRINGS } from "./strings";

const TICK_MS = 1000;

function Countdown({ onExpired }: { onExpired: (expired: boolean) => void }): React.ReactNode {
  const [issuedAt] = useState(() => Date.now());
  const [now, setNow] = useState(issuedAt);
  const left = qrSecondsLeft(issuedAt, now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    onExpired(left === 0);
  }, [left, onExpired]);
  return (
    <p role="timer" className="text-center text-xs tabular-nums text-muted-foreground">
      {left === 0 ? WA_STRINGS.settings.qrExpired : WA_STRINGS.settings.qrExpiresIn(left)}
    </p>
  );
}

export function QrPanel({
  base64,
  pairingCode,
  loading,
  failed,
  onRefresh,
}: {
  base64: string | null;
  pairingCode: string | null;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
}): React.ReactNode {
  const [expired, setExpired] = useState(false);
  return (
    <div className="space-y-3">
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {WA_STRINGS.settings.qrSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="mx-auto flex aspect-square w-56 max-w-full items-center justify-center rounded-md border bg-white p-2">
        {base64 === null ? (
          <p className="px-2 text-center text-sm text-neutral-600">
            {failed ? WA_STRINGS.settings.qrFailed : WA_STRINGS.settings.qrLoading}
          </p>
        ) : (
          // biome-ignore lint/performance/noImgElement: QR code is an inline data URL
          <img
            src={qrImageSrc(base64)}
            alt={WA_STRINGS.settings.qrAlt}
            className={expired ? "h-full w-full opacity-30" : "h-full w-full"}
          />
        )}
      </div>
      {base64 !== null && <Countdown key={base64} onExpired={setExpired} />}
      {pairingCode !== null && (
        <p className="text-center text-sm">
          {WA_STRINGS.settings.qrPairingCode}:{" "}
          <span className="font-mono font-semibold tracking-widest">{pairingCode}</span>
        </p>
      )}
      <div className="flex flex-col items-center gap-1">
        <Button
          variant={expired ? "default" : "outline"}
          size="sm"
          disabled={loading}
          onClick={onRefresh}
        >
          {WA_STRINGS.settings.qrNew}
        </Button>
        <p className="text-xs text-muted-foreground">{WA_STRINGS.settings.waiting}</p>
      </div>
    </div>
  );
}
