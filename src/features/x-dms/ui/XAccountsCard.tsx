"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MultiCombobox } from "@/components/ui/MultiCombobox";
import { formatDateTime } from "@/lib/formatDateTime";
import { useViewerZone } from "@/lib/useViewerZone";
import { readCsrfToken } from "@/utils/csrfCookie";
import type { XAccountSettings } from "../accountAdmin";
import {
  disconnectXAccountAction,
  setXAccountMembersAction,
  updateXAccountAction,
} from "../actions";
import { XChatKeysRow } from "./XChatKeysRow";
import { XConnectButton } from "./XConnectButton";

const STATUS_LABEL: Record<XAccountSettings["status"], string> = {
  connected: "Conectada",
  reconnect_required: "Reconexão necessária",
};

const memberCount = (n: number): string => (n === 1 ? "1 membro" : `${n} membros`);

export function XAccountCard({
  account,
  users,
}: {
  account: XAccountSettings;
  users: { id: string; name: string }[];
}): React.ReactNode {
  const zone = useViewerZone();
  const router = useRouter();
  const [name, setName] = useState(account.displayName);
  const [overdue, setOverdue] = useState(String(account.overdueAfterHours));
  const [members, setMembers] = useState(account.memberIds);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const result = await updateXAccountAction(
        { accountId: account.id, displayName: name, overdueAfterHours: Number(overdue) },
        readCsrfToken(),
      );
      if (!result.ok) {
        setError(result.error.id);
        return;
      }
      const membership = await setXAccountMembersAction(
        { accountId: account.id, userIds: members },
        readCsrfToken(),
      );
      if (!membership.ok) setError(membership.error.id);
      else router.refresh();
    } finally {
      setPending(false);
    }
  }
  async function disconnect(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const result = await disconnectXAccountAction({ accountId: account.id }, readCsrfToken());
      if (!result.ok) setError(result.error.id);
      else router.refresh();
    } finally {
      setPending(false);
      setConfirm(false);
    }
  }
  const needsReconnect = account.status === "reconnect_required";
  return (
    <section className="space-y-4 rounded-lg border p-4" aria-label={account.displayName}>
      <div>
        <h2 className="font-medium">@{account.username}</h2>
        <p className="text-sm text-muted-foreground">
          {STATUS_LABEL[account.status]}, {memberCount(account.memberIds.length)}, última
          sincronização{" "}
          {account.lastSyncAt === null
            ? "nunca"
            : zone === null
              ? null
              : formatDateTime(account.lastSyncAt, zone, {
                  year: "numeric",
                  month: "numeric",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  second: "2-digit",
                })}
        </p>
      </div>
      {needsReconnect && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">
            Reconexão necessária{account.lastErrorId !== null ? ` (${account.lastErrorId})` : ""}
          </p>
          <XConnectButton label="Reconectar" />
        </div>
      )}
      {!needsReconnect && account.lastErrorId !== null && (
        <p className="text-sm">Último erro: {account.lastErrorId}</p>
      )}
      <XChatKeysRow account={account} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label htmlFor={`${account.id}-name`} className="space-y-1 text-sm">
          Nome de exibição
          <Input
            id={`${account.id}-name`}
            aria-label="Nome de exibição"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label htmlFor={`${account.id}-overdue`} className="space-y-1 text-sm">
          Atrasado após (horas)
          <Input
            id={`${account.id}-overdue`}
            aria-label="Atrasado após (horas)"
            type="number"
            min={1}
            value={overdue}
            onChange={(event) => setOverdue(event.target.value)}
          />
        </label>
      </div>
      <MultiCombobox
        ariaLabel="Membros da conta do X"
        values={members}
        onChange={setMembers}
        options={users.map((user) => ({ value: user.id, label: user.name }))}
      />
      {error !== null && <p role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => void save()}>
          Salvar conta do X
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => setConfirm(true)}>
          Desconectar
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Desconectar conta do X?"
        description="A sincronização e o envio serão interrompidos e a conexão será revogada. As conversas armazenadas serão removidas."
        confirmLabel="Desconectar conta do X"
        onConfirm={() => void disconnect()}
        pending={pending}
      />
    </section>
  );
}

export function XAccountsCard({
  enabled,
  accounts,
  users,
}: {
  enabled: boolean;
  accounts: XAccountSettings[];
  users: { id: string; name: string }[];
}): React.ReactNode {
  if (!enabled) return null;
  return (
    <section className="space-y-4" aria-label="Contas do X">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-medium">Contas do X</h2>
        <XConnectButton label="Conectar conta do X" />
      </div>
      {accounts.map((account) => (
        <XAccountCard key={account.id} account={account} users={users} />
      ))}
    </section>
  );
}
