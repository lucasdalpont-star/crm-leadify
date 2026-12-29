"use client";
import { createContext, type ReactNode, useContext } from "react";
import { resolveDisplayZone } from "./displayZone";

const ViewerTimeZoneContext = createContext<string | null>(null);

export function ViewerTimeZoneProvider({
  value,
  children,
}: {
  value: string | null;
  children: ReactNode;
}): ReactNode {
  return <ViewerTimeZoneContext.Provider value={value}>{children}</ViewerTimeZoneContext.Provider>;
}

export function useViewerZone(): string {
  return resolveDisplayZone(useContext(ViewerTimeZoneContext));
}
