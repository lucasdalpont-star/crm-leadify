"use client";
import { usePathname } from "next/navigation";
import type React from "react";
import { InboxFolderRail } from "@/features/email/InboxFolderRail";

export function InboxShell({
  newEmailEnabled,
  mailboxConfigured = true,
  xAccountsConfigured = false,
  whatsAppConfigured = false,
  emailAvailable = true,
  children,
}: {
  newEmailEnabled: boolean;
  mailboxConfigured?: boolean;
  xAccountsConfigured?: boolean;
  whatsAppConfigured?: boolean;
  emailAvailable?: boolean;
  children: React.ReactNode;
}): React.ReactNode {
  const pathname = usePathname();
  const onEmailLanding = pathname === "/inbox" || pathname === "/inbox/";
  if (!mailboxConfigured && !xAccountsConfigured && !whatsAppConfigured && onEmailLanding)
    return <>{children}</>;
  return (
    <div className="flex h-full min-h-0">
      <InboxFolderRail newEmailEnabled={newEmailEnabled} emailAvailable={emailAvailable} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
