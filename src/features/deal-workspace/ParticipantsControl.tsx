"use client";
import { Plus } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { ParticipantsDialog } from "./ParticipantsDialog";
import { useParticipants } from "./useParticipants";

export function ParticipantsControl({
  dealId,
  orgId,
  orgName,
}: {
  dealId: string;
  orgId: string | null;
  orgName: string | null;
}): React.ReactNode {
  const [open, setOpen] = useState(false);
  const data = useParticipants(dealId, orgId);
  const count = data.participants.length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-0.5 text-sm font-semibold text-primary hover:underline"
      >
        {count === 0 ? (
          <>
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            Participantes
          </>
        ) : (
          `${count} ${count === 1 ? "participante" : "participantes"}`
        )}
      </button>
      <ParticipantsDialog
        open={open}
        onOpenChange={setOpen}
        title={orgName ?? "este negócio"}
        orgId={orgId}
        data={data}
      />
    </>
  );
}
