"use client";

import type React from "react";
import { createContext, useContext } from "react";

export interface WhatsAppAccess {
  enabled: boolean;
  canManage: boolean;
  userId: string;
}

const NONE: WhatsAppAccess = { enabled: false, canManage: false, userId: "" };
const WhatsAppAccessContext = createContext<WhatsAppAccess>(NONE);

export function WhatsAppAccessProvider({
  enabled,
  canManage,
  userId,
  children,
}: WhatsAppAccess & { children: React.ReactNode }): React.ReactNode {
  return (
    <WhatsAppAccessContext.Provider value={{ enabled, canManage, userId }}>
      {children}
    </WhatsAppAccessContext.Provider>
  );
}

export function useWhatsAppAccess(): WhatsAppAccess {
  return useContext(WhatsAppAccessContext);
}
