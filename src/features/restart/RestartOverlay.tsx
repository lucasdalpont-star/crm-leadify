"use client";
import { type ReactNode, useCallback, useEffect, useSyncExternalStore } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { observeFetch } from "./fetchObserver";
import type { RestartMonitor } from "./restartMonitor";
import { restartMonitor } from "./restartMonitorInstance";

const serverSnapshot = (): boolean => false;

export function RestartOverlay({
  monitor = restartMonitor,
}: {
  monitor?: RestartMonitor;
}): ReactNode {
  const subscribe = useCallback((listener: () => void) => monitor.subscribe(listener), [monitor]);
  const restarting = useSyncExternalStore(subscribe, () => monitor.isRestarting(), serverSnapshot);
  useEffect(() => {
    const original = window.fetch;
    const observed = observeFetch(original.bind(window), window.location.origin, () =>
      monitor.reportSuspect(),
    );
    window.fetch = observed;
    return () => {
      if (window.fetch === observed) window.fetch = original;
    };
  }, [monitor]);
  if (!restarting) return null;
  return (
    <AlertDialog open>
      <AlertDialogContent className="inset-0 left-0 top-0 flex h-full max-w-none translate-x-0 translate-y-0 flex-col items-center justify-center gap-4 rounded-none border-0 bg-background p-8 text-center shadow-none data-[state=open]:slide-in-from-left-0 data-[state=open]:slide-in-from-top-0 data-[state=open]:zoom-in-100">
        <AlertDialogTitle className="text-2xl font-bold">Volto em instantes</AlertDialogTitle>
        <AlertDialogDescription className="max-w-lg text-lg">
          O workspace está reiniciando, normalmente por causa de uma atualização. Esta página
          recarrega sozinha e o que você já salvou está seguro.
        </AlertDialogDescription>
      </AlertDialogContent>
    </AlertDialog>
  );
}
