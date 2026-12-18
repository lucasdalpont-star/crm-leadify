"use client";

import { MoreVertical } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { WhatsAppAccountStatus, WhatsAppAdminAccount } from "../types";
import { formatPhone, formatRelativeMinutes } from "./format";
import { WA_STRINGS } from "./strings";

const S = WA_STRINGS.settings;

const STATUS_VARIANT: Record<WhatsAppAccountStatus, BadgeProps["variant"]> = {
  connected: "success",
  connecting: "secondary",
  disconnected: "outline",
  error: "destructive",
};

export type AccountAction = "members" | "defaults" | "reconnect" | "disconnect" | "delete";

export function WhatsAppAccountCard({
  account,
  pipelineName,
  stageName,
  ownerName,
  onAction,
}: {
  account: WhatsAppAdminAccount;
  pipelineName: string | null;
  stageName: string | null;
  ownerName: string | null;
  onAction: (action: AccountAction) => void;
}): React.ReactNode {
  const hasDefaults = account.defaultPipelineId !== null;
  return (
    <article
      aria-label={account.displayName}
      className="space-y-3 rounded-lg border bg-card p-4 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold">{account.displayName}</h2>
            <Badge variant={STATUS_VARIANT[account.status]}>
              {WA_STRINGS.statusLabels[account.status]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {account.phone === null ? S.noPhone : formatPhone(account.phone)}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 shrink-0 px-0"
              aria-label={`${WA_STRINGS.menu}: ${account.displayName}`}
            >
              <MoreVertical aria-hidden="true" className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onAction("members")}>
              {S.editMembers}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction("defaults")}>
              {S.editDefaults}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction("reconnect")}>
              {S.reconnect}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction("disconnect")}>
              {S.disconnect}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onAction("delete")} className="text-destructive">
              {S.deleteNumber}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{S.editMembersTitle}</dt>
          <dd>
            {account.memberUserIds.length === 0
              ? S.noMembers
              : S.members(account.memberUserIds.length)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{S.defaultFunnel}</dt>
          <dd>
            {hasDefaults
              ? `${pipelineName ?? S.none} / ${stageName ?? S.none}${ownerName === null ? "" : ` (${ownerName})`}`
              : S.noDefaults}
          </dd>
        </div>
      </dl>
      {account.lastError !== null && account.status !== "connected" && (
        <p role="alert" className="text-xs text-destructive">
          {S.lastError}: {account.lastError}
          {account.lastEventAt !== null && ` (${formatRelativeMinutes(account.lastEventAt)})`}
        </p>
      )}
    </article>
  );
}
