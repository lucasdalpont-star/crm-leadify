import { redirect } from "next/navigation";
import type React from "react";
import { env } from "@/config/env";
import { db } from "@/db/client";
import { listActorMailboxes } from "@/features/email/actorMailboxes";
import { isEmailAvailable } from "@/features/email/emailAvailability";
import { listWhatsAppAccountsForActor } from "@/features/whatsapp/reads";
import { isWhatsAppEnabled } from "@/features/whatsapp/settings";
import { listXAccountsForActor } from "@/features/x-dms/reads";
import { isXDmsEnabled } from "@/features/x-dms/settings";
import { createContext } from "@/server/trpc/context";
import { InboxShell } from "./InboxShell";

export default async function InboxLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactNode> {
  const ctx = await createContext();
  if (ctx.actor === null) {
    redirect("/login");
  }
  const signal = AbortSignal.timeout(8000);
  const [mailbox, xAccounts, whatsAppAccounts] = await Promise.all([
    listActorMailboxes(db, ctx.actor.id, signal),
    isXDmsEnabled() ? listXAccountsForActor(db, ctx.actor.id, signal) : Promise.resolve([]),
    isWhatsAppEnabled()
      ? listWhatsAppAccountsForActor(db, ctx.actor.id, signal)
      : Promise.resolve([]),
  ]);
  return (
    <InboxShell
      newEmailEnabled={mailbox.some((choice) => choice.status === "connected")}
      mailboxConfigured={mailbox.length > 0}
      xAccountsConfigured={xAccounts.length > 0}
      whatsAppConfigured={whatsAppAccounts.length > 0}
      emailAvailable={isEmailAvailable(mailbox.length, env)}
    >
      {children}
    </InboxShell>
  );
}
