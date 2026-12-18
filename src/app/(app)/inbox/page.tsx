import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/config/env";
import { EMAIL_CONNECT_PARAM } from "@/constants/emailConnect";
import { STRINGS } from "@/constants/strings";
import { listActorMailboxes } from "@/features/email/actorMailboxes";
import { ConnectNotice } from "@/features/email/ConnectNotice";
import { EmailNotConfiguredNotice } from "@/features/email/EmailNotConfiguredNotice";
import { isEmailAvailable } from "@/features/email/emailAvailability";
import { parseFolder } from "@/features/email/inboxFolders";
import { isMailboxConnected } from "@/features/email/inboxZero";
import { readMailboxSyncPhase } from "@/features/email/mailboxSyncPhase";
import { timed, timingRoute } from "@/features/observability/serverTiming";
import { canManageWhatsApp } from "@/features/whatsapp/access";
import { listWhatsAppAccountsForActor } from "@/features/whatsapp/reads";
import { isWhatsAppEnabled } from "@/features/whatsapp/settings";
import { NoInboxChannelsNotice } from "@/features/whatsapp/ui/NoInboxChannelsNotice";
import { WA_INBOX_PATH } from "@/features/whatsapp/ui/routes";
import { listXAccountsForActor } from "@/features/x-dms/reads";
import { isXDmsEnabled } from "@/features/x-dms/settings";
import { xListHref } from "@/features/x-dms/ui/xRoutes";
import { createContext } from "@/server/trpc/context";
import { InboxListClient } from "./InboxListClient";

export const metadata = { title: STRINGS.inbox.title };

async function redirectToFirstChannel(
  db: Awaited<ReturnType<typeof createContext>>["db"],
  actorId: string,
): Promise<void> {
  const signal = AbortSignal.timeout(8000);
  const [whatsAppAccounts, xAccounts] = await Promise.all([
    isWhatsAppEnabled() ? listWhatsAppAccountsForActor(db, actorId, signal) : Promise.resolve([]),
    isXDmsEnabled() ? listXAccountsForActor(db, actorId, signal) : Promise.resolve([]),
  ]);
  if (whatsAppAccounts.length > 0) redirect(WA_INBOX_PATH);
  const firstX = xAccounts[0];
  if (firstX !== undefined) redirect(xListHref(firstX.id, "inbox"));
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactNode> {
  await timingRoute("/inbox");
  const ctx = await createContext();
  if (ctx.actor === null) {
    redirect("/login");
  }
  const sp = await searchParams;
  const rawMailbox = sp.mailbox;
  const parsed = z.uuid().optional().safeParse(rawMailbox);
  if (!parsed.success) notFound();
  const mailbox = parsed.data;
  const actorId = ctx.actor.id;
  const choices = await timed("inbox.mailboxes", () =>
    listActorMailboxes(ctx.db, actorId, new AbortController().signal),
  );
  if (choices.length === 0 && !isEmailAvailable(choices.length, env)) {
    await redirectToFirstChannel(ctx.db, actorId);
    return <NoInboxChannelsNotice canManage={canManageWhatsApp(ctx.actor)} />;
  }
  const notice = (
    <ConnectNotice status={sp[EMAIL_CONNECT_PARAM]} className="shrink-0 border-b px-4 py-2" />
  );
  if (choices.length === 0)
    return (
      <>
        {notice}
        <EmailNotConfiguredNotice />
      </>
    );
  if (mailbox !== undefined) {
    if (!choices.some((choice) => choice.id === mailbox && choice.kind === "team")) notFound();
  }
  const initialSyncPhase = await timed("inbox.syncPhase", () =>
    readMailboxSyncPhase(ctx.db, { actorId, mailbox }, AbortSignal.timeout(8000)),
  );
  const folder = parseFolder(typeof sp.folder === "string" ? sp.folder : undefined);
  return (
    <>
      {notice}
      <InboxListClient
        selfActorId={ctx.actor.id}
        folder={folder}
        mailbox={mailbox}
        mailboxConnected={isMailboxConnected(choices, mailbox)}
        initialSyncPhase={initialSyncPhase}
      />
    </>
  );
}
