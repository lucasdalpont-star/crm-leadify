"use client";

import { useInboxRealtime } from "@/features/email/useInboxRealtime";

export function useWhatsAppInboxRealtime(selfActorId: string): void {
  useInboxRealtime({ selfActorId });
}
