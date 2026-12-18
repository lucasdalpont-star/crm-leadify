"use client";

import type React from "react";
import { createContext, useContext } from "react";

export interface WhatsAppAccess {
  enabled: boolean;
  canManage: boolean;
}

const NONE: WhatsAppAccess = { enabled: false, canManage: false };
const WhatsAppAccessContext = createContext<WhatsAppAccess>(NONE);

export function WhatsAppAccessProvider({
  enabled,
  canManage,
  children,
}: WhatsAppAccess & { children: React.ReactNode }): React.ReactNode {
  return (
    <WhatsAppAccessContext.Provider value={{ enabled, canManage }}>
      {children}
    </WhatsAppAccessContext.Provider>
  );
}

export function useWhatsAppAccess(): WhatsAppAccess {
  return useContext(WhatsAppAccessContext);
}
