import { AlertCircle, Check, CheckCheck, Clock } from "lucide-react";
import type { WhatsAppMessageStatus } from "../types";
import { WA_STRINGS } from "./strings";

const LABELS: Record<WhatsAppMessageStatus, string> = {
  pending: WA_STRINGS.statusPending,
  sent: WA_STRINGS.statusSent,
  delivered: WA_STRINGS.statusDelivered,
  read: WA_STRINGS.statusRead,
  failed: WA_STRINGS.statusFailed,
};

export function MessageStatusIcon({ status }: { status: WhatsAppMessageStatus }): React.ReactNode {
  const props = { "aria-hidden": true, className: "h-3.5 w-3.5" } as const;
  return (
    <span role="img" aria-label={LABELS[status]} className="inline-flex">
      {status === "pending" && <Clock {...props} />}
      {status === "sent" && <Check {...props} />}
      {status === "delivered" && <CheckCheck {...props} />}
      {status === "read" && <CheckCheck {...props} className="h-3.5 w-3.5 text-sky-500" />}
      {status === "failed" && <AlertCircle {...props} className="h-3.5 w-3.5 text-destructive" />}
    </span>
  );
}
