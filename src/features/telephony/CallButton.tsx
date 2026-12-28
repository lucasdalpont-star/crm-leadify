"use client";
import { Phone } from "lucide-react";
import type React from "react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { readCsrfToken } from "@/utils/csrfCookie";
import { startCallAction } from "./actions";
import { TELEPHONY_STRINGS, telephonyErrorMessage } from "./strings";
import { useTelephonyConnected } from "./TelephonyProvider";

export function CallButton({
  personId,
  dealId,
  phone,
}: {
  personId: string;
  dealId: string | null;
  phone: string;
}): React.ReactNode {
  const connected = useTelephonyConnected();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  if (!connected) return null;

  async function call(): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      const r = await startCallAction({ personId, dealId, phone }, readCsrfToken());
      if (r.ok) toast.success(TELEPHONY_STRINGS.calling);
      else toast.error(telephonyErrorMessage(r.error.id));
    } catch {
      toast.error(TELEPHONY_STRINGS.unconfirmed);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: propagation guard only
    // biome-ignore lint/a11y/useKeyWithClickEvents: propagation guard only
    <span className="ml-2 inline-flex" onClick={(e) => e.stopPropagation()}>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`${TELEPHONY_STRINGS.callTo} ${phone}`}
        className="h-6 gap-1 px-2 text-xs"
        onClick={() => void call()}
      >
        <Phone aria-hidden="true" className="h-3 w-3" />
        {TELEPHONY_STRINGS.call}
      </Button>
    </span>
  );
}
