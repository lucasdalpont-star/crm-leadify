"use client";

import { ChevronLeft, MoreVertical } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/Select";
import { LinkExistingCombobox } from "@/features/email/LinkExistingCombobox";
import { trpc } from "@/lib/trpc-client";
import type { WhatsAppConversationRow } from "../types";
import { CreateDealDialog } from "./CreateDealDialog";
import { contactLabel, formatPhone } from "./format";
import { WA_STRINGS } from "./strings";
import { useWhatsAppInvalidate } from "./useWhatsAppInvalidate";

interface ConversationHeaderProps {
  conversation: WhatsAppConversationRow;
  accountName: string;
  backHref: string | null;
  onLeave?: () => void;
  compact?: boolean;
}

function LinkedChip({
  label,
  name,
  href,
  action,
}: {
  label: string;
  name: string;
  href: string;
  action: string;
}): React.ReactNode {
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Link
        href={href}
        aria-label={`${action}: ${name}`}
        className="min-w-0 truncate font-medium text-primary hover:underline"
      >
        {name}
      </Link>
    </p>
  );
}

function Assignee({ conversation }: { conversation: WhatsAppConversationRow }): React.ReactNode {
  const users = trpc.identity.assignableUsers.useQuery();
  const invalidate = useWhatsAppInvalidate();
  const assign = trpc.whatsapp.assign.useMutation({
    onSuccess: () => void invalidate(),
    onError: () => {
      toast.error(WA_STRINGS.assignFailed);
    },
  });
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{WA_STRINGS.assignee}</span>
      <Select
        ariaLabel={WA_STRINGS.assignTo}
        value={conversation.assignedUserId ?? ""}
        onChange={(userId) =>
          assign.mutate({ conversationId: conversation.id, userId: userId === "" ? null : userId })
        }
        options={[
          { value: "", label: WA_STRINGS.unassigned },
          ...(users.data ?? []).map((u) => ({ value: u.id, label: u.name })),
        ]}
        disabled={assign.isPending}
        triggerClassName="h-8 w-44 max-w-full"
      />
    </div>
  );
}

function LinkPerson({ conversation }: { conversation: WhatsAppConversationRow }): React.ReactNode {
  const invalidate = useWhatsAppInvalidate();
  const link = trpc.whatsapp.linkPerson.useMutation({
    onSuccess: () => void invalidate(),
    onError: () => {
      toast.error(WA_STRINGS.linkFailed);
    },
  });
  const pick = (personId: string): void =>
    link.mutate({ conversationId: conversation.id, personId });
  if (conversation.personId !== null && conversation.personName !== null)
    return (
      <div className="flex min-w-0 items-center gap-2">
        <LinkedChip
          label={WA_STRINGS.person}
          name={conversation.personName}
          href={`/contacts/people/${conversation.personId}`}
          action={WA_STRINGS.openContact}
        />
        <div className="w-36 shrink-0">
          <LinkExistingCombobox
            kind="person"
            triggerLabel={WA_STRINGS.changePerson}
            onPick={pick}
          />
        </div>
      </div>
    );
  return (
    <div className="w-44">
      <LinkExistingCombobox kind="person" triggerLabel={WA_STRINGS.linkPerson} onPick={pick} />
    </div>
  );
}

function LinkDeal({
  conversation,
  title,
}: {
  conversation: WhatsAppConversationRow;
  title: string;
}): React.ReactNode {
  const invalidate = useWhatsAppInvalidate();
  const [dialog, setDialog] = useState(false);
  const link = trpc.whatsapp.linkDeal.useMutation({
    onSuccess: () => void invalidate(),
    onError: () => {
      toast.error(WA_STRINGS.linkFailed);
    },
  });
  if (conversation.dealId !== null && conversation.dealTitle !== null)
    return (
      <LinkedChip
        label={WA_STRINGS.deal}
        name={conversation.dealTitle}
        href={`/deals/${conversation.dealId}`}
        action={WA_STRINGS.openDeal}
      />
    );
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => setDialog(true)}>
        {WA_STRINGS.createDeal}
      </Button>
      <div className="w-40">
        <LinkExistingCombobox
          kind="deal"
          triggerLabel={WA_STRINGS.linkDeal}
          onPick={(dealId) => link.mutate({ conversationId: conversation.id, dealId })}
        />
      </div>
      <CreateDealDialog
        open={dialog}
        onOpenChange={setDialog}
        conversationId={conversation.id}
        suggestedTitle={title}
      />
    </div>
  );
}

function ConversationMenu({
  conversation,
  onLeave,
}: {
  conversation: WhatsAppConversationRow;
  onLeave?: () => void;
}): React.ReactNode {
  const invalidate = useWhatsAppInvalidate();
  const onError = (): void => {
    toast.error(WA_STRINGS.actionFailed);
  };
  const archive = trpc.whatsapp.archive.useMutation({
    onSuccess: () => {
      void invalidate();
      onLeave?.();
    },
    onError,
  });
  const unarchive = trpc.whatsapp.unarchive.useMutation({
    onSuccess: () => {
      void invalidate();
      onLeave?.();
    },
    onError,
  });
  const markUnread = trpc.whatsapp.markUnread.useMutation({
    onSuccess: () => {
      void invalidate();
      onLeave?.();
    },
    onError,
  });
  const input = { conversationId: conversation.id };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 shrink-0 px-0"
          aria-label={WA_STRINGS.menu}
        >
          <MoreVertical aria-hidden="true" className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => markUnread.mutate(input)}>
          {WA_STRINGS.markUnread}
        </DropdownMenuItem>
        {conversation.archived ? (
          <DropdownMenuItem onSelect={() => unarchive.mutate(input)}>
            {WA_STRINGS.unarchive}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => archive.mutate(input)}>
            {WA_STRINGS.archive}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ConversationHeader({
  conversation,
  accountName,
  backHref,
  onLeave,
  compact = false,
}: ConversationHeaderProps): React.ReactNode {
  const name = contactLabel(conversation);
  const phone = formatPhone(conversation.contactPhone);
  const Heading = compact ? "h3" : "h1";
  return (
    <header className="shrink-0 space-y-2 border-b bg-card px-3 py-2">
      <div className="flex items-center gap-2">
        {backHref !== null && (
          <Link
            href={backHref}
            aria-label={WA_STRINGS.back}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </Link>
        )}
        <Avatar name={name} src={conversation.contactAvatarUrl} className="h-9 w-9" />
        <div className="min-w-0 flex-1">
          <Heading className="truncate text-base font-semibold">{name}</Heading>
          <p className="truncate text-xs text-muted-foreground">
            {conversation.isGroup && `${WA_STRINGS.group} · `}
            {phone !== "" && name !== phone ? `${phone} · ` : ""}
            {accountName}
          </p>
        </div>
        {!compact && <ConversationMenu conversation={conversation} onLeave={onLeave} />}
      </div>
      {!compact && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Assignee conversation={conversation} />
          <LinkPerson conversation={conversation} />
          <LinkDeal conversation={conversation} title={conversation.contactName ?? ""} />
        </div>
      )}
    </header>
  );
}
