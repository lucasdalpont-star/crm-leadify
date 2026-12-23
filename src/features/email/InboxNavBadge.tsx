"use client";
import { trpc } from "@/lib/trpc-client";
import { useInboxRealtime } from "./useInboxRealtime";

export function InboxNavBadge({
  selfActorId,
  channel,
}: {
  selfActorId: string;
  channel: "email" | "whatsapp";
}): React.ReactNode {
  useInboxRealtime({ selfActorId });
  const emailCount = trpc.email.inbox.unreadCount.useQuery().data ?? 0;
  const xEnabled = trpc.xDms.enabled.useQuery().data === true;
  const xCount = trpc.xDms.unreadCount.useQuery({}, { enabled: xEnabled }).data ?? 0;
  const waEnabled = trpc.whatsapp.enabled.useQuery().data === true;
  const waCount = trpc.whatsapp.unreadCount.useQuery({}, { enabled: waEnabled }).data ?? 0;
  const emailTotal = emailCount + (xEnabled ? xCount : 0);
  const whatsAppTotal = waEnabled ? waCount : 0;
  const count = channel === "whatsapp" ? whatsAppTotal : emailTotal;
  if (count === 0) return null;
  return (
    <span
      role="status"
      aria-label={`${count} não lidos`}
      className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-500 px-1 text-xs font-medium tabular-nums text-white"
    >
      {count}
    </span>
  );
}
