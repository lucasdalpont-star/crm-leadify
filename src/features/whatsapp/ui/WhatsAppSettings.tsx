"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc-client";
import type { WhatsAppAdminAccount } from "../types";
import {
  DeleteDialog,
  DisconnectDialog,
  EditDefaultsDialog,
  EditMembersDialog,
} from "./AccountDialogs";
import { ConnectNumberDialog } from "./ConnectNumberDialog";
import { WA_STRINGS } from "./strings";
import { useWhatsAppInboxRealtime } from "./useWhatsAppInboxRealtime";
import { type AccountAction, WhatsAppAccountCard } from "./WhatsAppAccountCard";

type OpenDialog =
  | { kind: "connect" }
  | { kind: "reconnect"; account: WhatsAppAdminAccount }
  | { kind: AccountAction; account: WhatsAppAdminAccount };

export function WhatsAppSettings({
  selfActorId,
  initialAccounts,
  users,
}: {
  selfActorId: string;
  initialAccounts: WhatsAppAdminAccount[];
  users: { id: string; name: string }[];
}): React.ReactNode {
  useWhatsAppInboxRealtime(selfActorId);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const accountsQ = trpc.whatsapp.adminAccounts.useQuery(undefined, {
    initialData: initialAccounts,
  });
  const pipelines = trpc.pipeline.list.useQuery().data ?? [];
  const accounts = accountsQ.data;
  const close = (): void => setDialog(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setDialog({ kind: "connect" })}>
          {WA_STRINGS.settings.connectNumber}
        </Button>
      </div>
      {accountsQ.isError && (
        <p role="alert" className="text-sm text-destructive">
          {WA_STRINGS.settings.loadFailed}
        </p>
      )}
      {accounts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{WA_STRINGS.settings.empty}</p>
      ) : (
        <div className="space-y-3">
          {accounts.map((account) => {
            const pipeline = pipelines.find((p) => p.id === account.defaultPipelineId);
            return (
              <WhatsAppAccountCard
                key={account.id}
                account={account}
                pipelineName={pipeline?.name ?? null}
                stageName={
                  pipeline?.stages.find((s) => s.id === account.defaultStageId)?.name ?? null
                }
                ownerName={users.find((u) => u.id === account.defaultOwnerUserId)?.name ?? null}
                onAction={(kind) => setDialog({ kind, account })}
              />
            );
          })}
        </div>
      )}
      {dialog?.kind === "connect" && (
        <ConnectNumberDialog
          open
          onOpenChange={(open) => !open && close()}
          users={users}
          reconnect={null}
        />
      )}
      {dialog?.kind === "reconnect" && (
        <ConnectNumberDialog
          open
          onOpenChange={(open) => !open && close()}
          users={users}
          reconnect={{ id: dialog.account.id, displayName: dialog.account.displayName }}
        />
      )}
      {dialog?.kind === "members" && (
        <EditMembersDialog account={dialog.account} users={users} onClose={close} />
      )}
      {dialog?.kind === "defaults" && (
        <EditDefaultsDialog account={dialog.account} users={users} onClose={close} />
      )}
      {dialog?.kind === "disconnect" && (
        <DisconnectDialog account={dialog.account} onClose={close} />
      )}
      {dialog?.kind === "delete" && <DeleteDialog account={dialog.account} onClose={close} />}
    </div>
  );
}
