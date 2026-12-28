"use client";
import { Archive, Inbox, type LucideIcon, Mails, Pencil, Send, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type React from "react";
import { Tip } from "@/components/ui/tooltip";
import { STRINGS } from "@/constants/strings";
import { BULK_EMAIL_PATH, BULK_EMAIL_STRINGS } from "@/features/email/bulk/ui/strings";
import { WA_INBOX_PATH } from "@/features/whatsapp/ui/routes";
import { WA_STRINGS } from "@/features/whatsapp/ui/strings";
import { WhatsAppAccountRailLinks } from "@/features/whatsapp/ui/WhatsAppAccountRailLinks";
import { XAccountRailLinks } from "@/features/x-dms/ui/XAccountRailLinks";
import { trpc } from "@/lib/trpc-client";
import { cn } from "@/lib/utils";
import { FOLDER_KEYS, FOLDER_LABELS, type FolderKey, parseFolder } from "./inboxFolders";
import { MailboxRailTree } from "./MailboxRailTree";

const COMPOSE_PATH = "/inbox/compose";
const X_INBOX_PREFIX = "/inbox/x/";

function whatsAppRoute(pathname: string): { on: boolean; accountId: string | null } {
  if (pathname !== WA_INBOX_PATH && !pathname.startsWith(`${WA_INBOX_PATH}/`))
    return { on: false, accountId: null };
  const accountId = pathname.slice(WA_INBOX_PATH.length).split("/")[1] ?? null;
  return { on: true, accountId: accountId === "" ? null : accountId };
}

function activeXAccount(pathname: string): string | null {
  if (!pathname.startsWith(X_INBOX_PREFIX)) return null;
  return pathname.slice(X_INBOX_PREFIX.length).split("/")[0] ?? null;
}

function deriveActive(
  pathname: string,
  params: URLSearchParams,
): { folder: FolderKey | null; composeActive: boolean } {
  if (pathname === COMPOSE_PATH) return { folder: null, composeActive: true };
  if (pathname.startsWith(BULK_EMAIL_PATH)) return { folder: null, composeActive: false };
  if (pathname.startsWith(X_INBOX_PREFIX) || whatsAppRoute(pathname).on)
    return { folder: null, composeActive: false };
  if (pathname.startsWith("/inbox/")) return { folder: "inbox", composeActive: false };
  return { folder: parseFolder(params.get("folder")), composeActive: false };
}

const ICONS: Record<FolderKey, LucideIcon> = {
  inbox: Inbox,
  drafts: Pencil,
  outbox: SendHorizontal,
  sent: Send,
  archive: Archive,
};

const NEW_EMAIL_BUTTON_CLASSES =
  "mb-2 flex items-center justify-center gap-2 rounded-md bg-action px-3 py-2 text-sm font-medium text-action-foreground transition-transform active:scale-[0.96]";

export function InboxFolderRail({
  newEmailEnabled,
  emailAvailable: emailConfigured = true,
}: {
  newEmailEnabled: boolean;
  emailAvailable?: boolean;
}): React.ReactNode {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { folder: activeFolder, composeActive } = deriveActive(pathname, searchParams);
  const mailbox = searchParams.get("mailbox");
  const choices = trpc.email.mailboxes.useQuery().data ?? [];
  const teams = choices.filter((choice) => choice.kind === "team");
  const xAccounts = trpc.xDms.accounts.useQuery().data ?? [];
  const waEnabled = trpc.whatsapp.enabled.useQuery().data === true;
  const waAccounts = trpc.whatsapp.accounts.useQuery(undefined, { enabled: waEnabled }).data ?? [];
  const waRoute = whatsAppRoute(pathname);
  const emailAvailable = emailConfigured && !waRoute.on;
  const unreadCount = trpc.email.inbox.unreadCount.useQuery({ mailbox }).data ?? 0;
  return (
    <nav
      aria-label={emailAvailable ? "Pastas de e-mail" : WA_STRINGS.inboxTitle}
      className={cn(
        "w-60 shrink-0 flex-col gap-1 border-r p-3",
        waRoute.on ? "hidden lg:flex" : "flex",
      )}
    >
      {waRoute.on && waAccounts.length > 0 && (
        <fieldset className="m-0 mb-2 min-w-0 space-y-1 border-0 p-0">
          <legend className="px-2.5 text-xs font-medium text-muted-foreground">
            {WA_STRINGS.railHeading}
          </legend>
          <WhatsAppAccountRailLinks
            accounts={waAccounts}
            activeId={waRoute.accountId}
            allActive={waRoute.on && waRoute.accountId === null}
          />
        </fieldset>
      )}
      {emailAvailable &&
        (newEmailEnabled ? (
          <Tip label="Escrever um novo e-mail">
            <Link
              href={mailbox === null ? "/inbox/compose" : `/inbox/compose?mailbox=${mailbox}`}
              aria-current={composeActive ? "page" : undefined}
              className={cn(
                NEW_EMAIL_BUTTON_CLASSES,
                composeActive && "ring-2 ring-ring ring-offset-1",
              )}
            >
              <span aria-hidden="true">+</span> {STRINGS.inbox.composeTitle}
            </Link>
          </Tip>
        ) : (
          <Tip label="Para escrever, é preciso ter uma caixa de e-mail conectada">
            <button
              type="button"
              disabled
              className={cn(NEW_EMAIL_BUTTON_CLASSES, "cursor-not-allowed opacity-60")}
            >
              <span aria-hidden="true">+</span> {STRINGS.inbox.composeTitle}
            </button>
          </Tip>
        ))}

      {emailAvailable &&
        FOLDER_KEYS.map((key) => {
          const Glyph = ICONS[key];
          return (
            <Link
              key={key}
              href={`/inbox?folder=${key}${mailbox !== null && key !== "drafts" && key !== "outbox" ? `&mailbox=${mailbox}` : ""}`}
              aria-current={activeFolder === key ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm",
                activeFolder === key
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-foreground hover:bg-accent",
              )}
            >
              <Glyph aria-hidden="true" className="h-4 w-4" />
              <span>{FOLDER_LABELS[key]}</span>
              {key === "inbox" && unreadCount > 0 && (
                <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>
          );
        })}
      {emailAvailable && choices.length > 0 && (
        <Link
          href={BULK_EMAIL_PATH}
          aria-current={pathname.startsWith(BULK_EMAIL_PATH) ? "page" : undefined}
          className={cn(
            "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm",
            pathname.startsWith(BULK_EMAIL_PATH)
              ? "bg-accent font-medium text-accent-foreground"
              : "text-foreground hover:bg-accent",
          )}
        >
          <Mails aria-hidden="true" className="h-4 w-4" />
          <span>{BULK_EMAIL_STRINGS.link}</span>
        </Link>
      )}
      {emailAvailable && teams.length > 0 && (
        <MailboxRailTree
          teams={teams}
          mailbox={mailbox}
          personalSelected={mailbox === null && activeXAccount(pathname) === null && !waRoute.on}
        />
      )}
      {!waRoute.on && xAccounts.length > 0 && (
        <fieldset className="m-0 mt-4 min-w-0 space-y-1 border-0 p-0">
          <legend className="px-2.5 text-xs font-medium text-muted-foreground">
            {STRINGS.inbox.xAccounts}
          </legend>
          <XAccountRailLinks accounts={xAccounts} activeId={activeXAccount(pathname)} />
        </fieldset>
      )}
    </nav>
  );
}
