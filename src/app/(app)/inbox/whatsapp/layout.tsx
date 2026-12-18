import { notFound, redirect } from "next/navigation";
import type React from "react";
import { STRINGS } from "@/constants/strings";
import { isWhatsAppEnabled } from "@/features/whatsapp/settings";
import { WhatsAppInboxShell } from "@/features/whatsapp/ui/WhatsAppInboxShell";
import { createContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";

export const metadata = { title: STRINGS.inbox.title };

export default async function WhatsAppInboxLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactNode> {
  const ctx = await createContext();
  if (ctx.actor === null) redirect("/login");
  if (!isWhatsAppEnabled()) notFound();
  const accounts = await createCaller(ctx).whatsapp.accounts();
  return (
    <WhatsAppInboxShell selfActorId={ctx.actor.id} initialAccounts={accounts}>
      {children}
    </WhatsAppInboxShell>
  );
}
