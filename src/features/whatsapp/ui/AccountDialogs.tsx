"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/Input";
import { MultiCombobox } from "@/components/ui/MultiCombobox";
import { trpc } from "@/lib/trpc-client";
import type { WhatsAppAdminAccount } from "../types";
import { DefaultsFields, defaultsPayload } from "./DefaultsFields";
import { WA_STRINGS } from "./strings";

const S = WA_STRINGS.settings;

interface Users {
  users: { id: string; name: string }[];
}

interface DialogBase {
  account: WhatsAppAdminAccount;
  onClose: () => void;
}

function SaveFooter({
  pending,
  onCancel,
  onSave,
}: {
  pending: boolean;
  onCancel: () => void;
  onSave: () => void;
}): React.ReactNode {
  return (
    <DialogFooter>
      <Button variant="outline" onClick={onCancel} disabled={pending}>
        {WA_STRINGS.cancel}
      </Button>
      <Button onClick={onSave} disabled={pending}>
        {pending ? WA_STRINGS.saving : WA_STRINGS.save}
      </Button>
    </DialogFooter>
  );
}

export function EditMembersDialog({
  account,
  users,
  onClose,
}: DialogBase & Users): React.ReactNode {
  const utils = trpc.useUtils();
  const [members, setMembers] = useState(account.memberUserIds);
  const [error, setError] = useState(false);
  const save = trpc.whatsapp.setMembers.useMutation({
    onSuccess: async () => {
      await utils.whatsapp.adminAccounts.invalidate();
      await utils.whatsapp.accounts.invalidate();
      onClose();
    },
    onError: () => setError(true),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{S.editMembersTitle}</DialogTitle>
          <DialogDescription>{account.displayName}</DialogDescription>
        </DialogHeader>
        <MultiCombobox
          ariaLabel={S.membersAria}
          values={members}
          onChange={setMembers}
          options={users.map((u) => ({ value: u.id, label: u.name }))}
        />
        <p className="text-xs text-muted-foreground">{S.membersHelp}</p>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {S.saveFailed}
          </p>
        )}
        <SaveFooter
          pending={save.isPending}
          onCancel={onClose}
          onSave={() => {
            setError(false);
            save.mutate({ accountId: account.id, memberUserIds: members });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditDefaultsDialog({
  account,
  users,
  onClose,
}: DialogBase & Users): React.ReactNode {
  const utils = trpc.useUtils();
  const [value, setValue] = useState({
    pipelineId: account.defaultPipelineId ?? "",
    stageId: account.defaultStageId ?? "",
    ownerId: account.defaultOwnerUserId ?? "",
  });
  const [error, setError] = useState(false);
  const save = trpc.whatsapp.setDefaults.useMutation({
    onSuccess: async () => {
      await utils.whatsapp.adminAccounts.invalidate();
      onClose();
    },
    onError: () => setError(true),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{S.editDefaultsTitle}</DialogTitle>
          <DialogDescription>{account.displayName}</DialogDescription>
        </DialogHeader>
        <DefaultsFields value={value} onChange={setValue} users={users} />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {S.saveFailed}
          </p>
        )}
        <SaveFooter
          pending={save.isPending}
          onCancel={onClose}
          onSave={() => {
            setError(false);
            save.mutate({ accountId: account.id, ...defaultsPayload(value) });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function DisconnectDialog({ account, onClose }: DialogBase): React.ReactNode {
  const utils = trpc.useUtils();
  const disconnect = trpc.whatsapp.disconnect.useMutation({
    onSuccess: async () => {
      await utils.whatsapp.adminAccounts.invalidate();
      await utils.whatsapp.accounts.invalidate();
      onClose();
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={S.disconnectTitle}
      description={`${account.displayName}: ${S.disconnectBody}`}
      confirmLabel={S.disconnectConfirm}
      destructive
      pending={disconnect.isPending}
      onConfirm={() => disconnect.mutate({ accountId: account.id })}
    />
  );
}

export function DeleteDialog({ account, onClose }: DialogBase): React.ReactNode {
  const utils = trpc.useUtils();
  const [typed, setTyped] = useState("");
  const remove = trpc.whatsapp.deleteAccount.useMutation({
    onSuccess: async () => {
      await utils.whatsapp.adminAccounts.invalidate();
      await utils.whatsapp.accounts.invalidate();
      onClose();
    },
  });
  const matches = typed.trim() === account.displayName.trim();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{S.deleteTitle}</DialogTitle>
          <DialogDescription>{S.deleteBody}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1 text-sm">
          <span>{S.deleteTypeName(account.displayName)}</span>
          <Input
            aria-label={S.deleteTypeName(account.displayName)}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
          />
        </div>
        {remove.isError && (
          <p role="alert" className="text-xs text-destructive">
            {S.saveFailed}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={remove.isPending}>
            {WA_STRINGS.cancel}
          </Button>
          <Button
            variant="destructive"
            disabled={!matches || remove.isPending}
            onClick={() => remove.mutate({ accountId: account.id })}
          >
            {S.deleteConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
