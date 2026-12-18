"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { WhatsAppAccountSummary } from "../types";
import { waListHref } from "./routes";
import { WA_STRINGS } from "./strings";

export function WhatsAppAccountRailLinks({
  accounts,
  activeId,
  allActive,
}: {
  accounts: WhatsAppAccountSummary[];
  activeId: string | null;
  allActive: boolean;
}): React.ReactNode {
  const total = accounts.reduce((sum, a) => sum + a.unread, 0);
  const item = (key: string, href: string, label: string, unread: number, active: boolean) => (
    <Link
      key={key}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm",
        active ? "bg-accent font-medium" : "hover:bg-accent",
      )}
    >
      <span className="truncate">{label}</span>
      {unread > 0 && (
        <span
          role="status"
          aria-label={WA_STRINGS.unreadCount(unread)}
          className="ml-auto rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums"
        >
          {unread}
        </span>
      )}
    </Link>
  );
  return (
    <>
      {accounts.length > 1 &&
        item("all", waListHref(null), WA_STRINGS.allNumbers, total, allActive)}
      {accounts.map((a) =>
        item(a.id, waListHref(a.id), a.displayName, a.unread, activeId === a.id),
      )}
    </>
  );
}
