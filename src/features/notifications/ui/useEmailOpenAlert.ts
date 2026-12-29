"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { STRINGS } from "@/constants/strings";
import { trpc } from "@/lib/trpc-client";
import { claimAlert } from "./claimAlert";
import { notificationHref } from "./deepLink";
import { isChimeReady, playOpenChime, unlockChimeOnGesture } from "./openChime";
import { openedText } from "./openedText";

const ALERT_DURATION_MS = 20_000;
const FEED_LIMIT = 50;
const L = STRINGS.notifications.openAlert;

export function useEmailOpenAlert(): (notificationId: string) => Promise<void> {
  const utils = trpc.useUtils();
  const router = useRouter();

  useEffect(() => unlockChimeOnGesture(), []);

  return useCallback(
    async (notificationId: string) => {
      const feed = await utils.notifications.feed.fetch({ limit: FEED_LIMIT }, { staleTime: 0 });
      const item = feed.find((entry) => entry.id === notificationId);
      if (item === undefined || item.readAt !== null) return;
      toast(L.title, {
        id: item.id,
        description: openedText(item.payload),
        duration: ALERT_DURATION_MS,
        action: {
          label: item.entityType === "deal" ? L.openDeal : L.openThread,
          onClick: () => router.push(notificationHref(item)),
        },
      });
      if (isChimeReady() && (await claimAlert(item.id))) playOpenChime();
    },
    [utils, router],
  );
}
