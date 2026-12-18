"use client";

import { CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import type { WhatsAppQr } from "../types";
import { DefaultsFields, defaultsPayload, EMPTY_DEFAULTS } from "./DefaultsFields";
import { formatPhone } from "./format";
import { QrPanel } from "./QrPanel";
import { WA_STRINGS } from "./strings";

const POLL_MS = 3000;
const S = WA_STRINGS.settings;

type Step = "details" | "qr" | "done";

export interface ConnectTarget {
  id: string;
  displayName: string;
}

interface ConnectNumberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  users: { id: string; name: string }[];
  reconnect: ConnectTarget | null;
}

function QrStep({
  target,
  initialQr,
  onConnected,
}: {
  target: ConnectTarget;
  initialQr: WhatsAppQr | null;
  onConnected: (phone: string | null) => void;
}): React.ReactNode {
  const utils = trpc.useUtils();
  const [fresh, setFresh] = useState<WhatsAppQr | null>(initialQr);
  const refresh = trpc.whatsapp.refreshQr.useMutation({
    onSuccess: (qr) => {
      setFresh(qr);
      void utils.whatsapp.accountStatus.invalidate();
    },
  });
  const status = trpc.whatsapp.accountStatus.useQuery(
    { accountId: target.id },
    { refetchInterval: POLL_MS },
  );
  const requested = useRef(false);
  const refreshMutate = refresh.mutate;
  useEffect(() => {
    if (requested.current || initialQr !== null) return;
    requested.current = true;
    refreshMutate({ accountId: target.id });
  }, [initialQr, target.id, refreshMutate]);

  const connected = status.data?.status === "connected";
  const phone = status.data?.phone ?? null;
  useEffect(() => {
    if (!connected) return;
    void utils.whatsapp.adminAccounts.invalidate();
    void utils.whatsapp.accounts.invalidate();
    onConnected(phone);
  }, [connected, phone, utils, onConnected]);

  const qr = status.data?.qr?.base64 != null ? status.data.qr : fresh;
  return (
    <QrPanel
      base64={qr?.base64 ?? null}
      pairingCode={qr?.pairingCode ?? null}
      loading={refresh.isPending}
      failed={refresh.isError || status.isError}
      onRefresh={() => refresh.mutate({ accountId: target.id })}
    />
  );
}

export function ConnectNumberDialog({
  open,
  onOpenChange,
  users,
  reconnect,
}: ConnectNumberDialogProps): React.ReactNode {
  const utils = trpc.useUtils();
  const [step, setStep] = useState<Step>(reconnect === null ? "details" : "qr");
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [defaults, setDefaults] = useState(EMPTY_DEFAULTS);
  const [created, setCreated] = useState<{ target: ConnectTarget; qr: WhatsAppQr | null } | null>(
    null,
  );
  const [phone, setPhone] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = trpc.whatsapp.createAccount.useMutation({
    onSuccess: (result) => {
      setCreated({
        target: { id: result.account.id, displayName: result.account.displayName },
        qr: result.qr,
      });
      setStep("qr");
      void utils.whatsapp.adminAccounts.invalidate();
    },
    onError: () => setError(S.saveFailed),
  });

  const target = reconnect ?? created?.target ?? null;
  const onConnected = useCallback((value: string | null) => {
    setPhone(value);
    setStep("done");
  }, []);

  function requestClose(next: boolean): void {
    if (!next && step === "qr") setConfirmClose(true);
    else onOpenChange(next);
  }

  const title =
    step === "details"
      ? S.stepName
      : step === "qr"
        ? reconnect === null
          ? S.stepQr
          : S.reconnectTitle
        : S.connectedTitle;
  const nameValid = name.trim() !== "";
  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {step === "details"
                ? S.stepNameHelp
                : step === "done"
                  ? ""
                  : (target?.displayName ?? "")}
            </DialogDescription>
          </DialogHeader>
          {step === "details" && (
            <div className="space-y-4">
              <div className="space-y-1 text-sm">
                <span>{S.nameLabel}</span>
                <Input
                  aria-label={S.nameLabel}
                  value={name}
                  maxLength={80}
                  placeholder={S.namePlaceholder}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="space-y-1 text-sm">
                <span>{S.membersLabel}</span>
                <MultiCombobox
                  ariaLabel={S.membersAria}
                  values={members}
                  onChange={setMembers}
                  options={users.map((u) => ({ value: u.id, label: u.name }))}
                />
                <p className="text-xs text-muted-foreground">{S.membersHelp}</p>
              </div>
              <DefaultsFields value={defaults} onChange={setDefaults} users={users} />
              {error !== null && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}
          {step === "qr" && target !== null && (
            <QrStep target={target} initialQr={created?.qr ?? null} onConnected={onConnected} />
          )}
          {step === "done" && (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <CheckCircle2 aria-hidden="true" className="h-10 w-10 text-success" />
              <p role="status" className="text-sm">
                {phone === null ? S.connectedBodyNoPhone : S.connectedBody(formatPhone(phone))}
              </p>
            </div>
          )}
          <DialogFooter>
            {step === "details" && (
              <>
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  {WA_STRINGS.cancel}
                </Button>
                <Button
                  disabled={!nameValid || create.isPending}
                  onClick={() => {
                    setError(null);
                    create.mutate({
                      displayName: name.trim(),
                      memberUserIds: members,
                      ...defaultsPayload(defaults),
                    });
                  }}
                >
                  {create.isPending ? WA_STRINGS.creating : S.generateQr}
                </Button>
              </>
            )}
            {step === "done" && <Button onClick={() => onOpenChange(false)}>{S.done}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title={S.closeConfirmTitle}
        description={S.closeConfirmBody}
        confirmLabel={S.closeConfirmLeave}
        cancelLabel={S.closeConfirmKeep}
        onConfirm={() => {
          setConfirmClose(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
