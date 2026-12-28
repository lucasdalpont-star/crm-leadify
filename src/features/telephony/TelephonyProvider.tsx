"use client";
import type React from "react";
import { createContext, useContext } from "react";

const TelephonyContext = createContext(false);

export function TelephonyProvider({
  connected,
  children,
}: {
  connected: boolean;
  children: React.ReactNode;
}): React.ReactNode {
  return <TelephonyContext.Provider value={connected}>{children}</TelephonyContext.Provider>;
}

export function useTelephonyConnected(): boolean {
  return useContext(TelephonyContext);
}
