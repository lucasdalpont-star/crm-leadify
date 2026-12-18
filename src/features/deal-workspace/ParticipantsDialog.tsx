"use client";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import type React from "react";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SHORT_MONTH_DATE_FORMAT } from "@/constants/dateFormats";
import { formatUserName } from "@/features/identity/formatUserName";
import { formatDateTime } from "@/lib/formatDateTime";
import { useBrowserZone } from "@/lib/useBrowserZone";
import { ParticipantLinkField } from "./ParticipantLinkField";
import type { useParticipants } from "./useParticipants";

export function ParticipantsDialog({
  open,
  onOpenChange,
  title,
  orgId,
  data,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  orgId: string | null;
  data: ReturnType<typeof useParticipants>;
}): React.ReactNode {
  const zone = useBrowserZone();
  const { participants, add, remove, createAndAdd } = data;
  const [removeError, setRemoveError] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Participants ({title})</DialogTitle>
        </DialogHeader>

        {open && (
          <ParticipantLinkField
            linked={participants.map((p) => ({ id: p.personId, name: p.name }))}
            orgId={orgId}
            onPick={(pick) => (pick.kind === "existing" ? add(pick.id) : createAndAdd(pick.name))}
          />
        )}
        {removeError !== null && (
          <p role="alert" className="text-xs text-destructive">
            {removeError}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Nome</th>
                <th className="py-2 pr-3 font-medium">Organização</th>
                <th className="py-2 pr-3 font-medium">E-mail</th>
                <th className="py-2 pr-3 font-medium">Telefone</th>
                <th className="py-2 pr-3 font-medium">Negócios fechados</th>
                <th className="py-2 pr-3 font-medium">Negócios abertos</th>
                <th className="py-2 pr-3 font-medium">Data da próxima atividade</th>
                <th className="py-2 pr-3 font-medium">Responsável</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {participants.map((p) => (
                <tr key={p.personId} className="border-b last:border-b-0">
                  <td className="py-2 pr-3">
                    <Link
                      href={`/contacts/people/${p.personId}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {p.name}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{p.orgName ?? "-"}</td>
                  <td className="py-2 pr-3">{p.primaryEmail ?? "-"}</td>
                  <td className="py-2 pr-3">{p.phone ?? "-"}</td>
                  <td className="py-2 pr-3 tabular-nums">{p.closedDeals}</td>
                  <td className="py-2 pr-3 tabular-nums">{p.openDeals}</td>
                  <td className="py-2 pr-3">
                    {p.nextActivityAt !== null && zone !== null
                      ? formatDateTime(p.nextActivityAt, zone, SHORT_MONTH_DATE_FORMAT)
                      : "-"}
                  </td>
                  <td className="py-2 pr-3">
                    {p.ownerName !== null ? formatUserName(p.ownerName) : "-"}
                  </td>
                  <td className="py-2 text-right">
                    {p.isPrimary && !p.isExplicit ? (
                      <span className="text-xs text-muted-foreground">Contato do negócio</span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remover ${p.name}`}
                        onClick={() => void remove(p.personId).then(setRemoveError)}
                        className="rounded p-1 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {participants.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-4 text-center text-muted-foreground">
                    Nenhum participante ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
