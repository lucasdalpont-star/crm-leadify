"use client";

import { useState } from "react";
import { Select } from "@/components/ui/Select";
import { MessageBodyFrame } from "@/features/email/MessageBodyFrame";
import { trpc } from "@/lib/trpc-client";
import type { AudienceFilter, AudienceMember } from "../audience";
import { BULK_EMAIL_STRINGS as S } from "./strings";

export function BulkPreview({
  filter,
  members,
}: {
  filter: AudienceFilter;
  members: AudienceMember[];
}): React.ReactNode {
  const [picked, setPicked] = useState("");
  const dealId = members.some((m) => m.dealId === picked) ? picked : (members[0]?.dealId ?? "");
  const q = trpc.email.bulk.preview.useQuery({ ...filter, dealId }, { enabled: dealId !== "" });
  if (dealId === "") return null;
  return (
    <section aria-label={S.preview} className="space-y-2 text-sm">
      <h2 className="font-medium">{S.preview}</h2>
      <span>{S.previewContact}</span>
      <Select
        ariaLabel={S.previewContact}
        value={dealId}
        onChange={setPicked}
        options={members.map((m) => ({ value: m.dealId, label: `${m.name} (${m.email})` }))}
        triggerClassName="w-full"
      />
      {q.isError && <p role="alert">{S.loadFailed}</p>}
      {q.data !== undefined && q.data.missing.length > 0 && (
        <p role="alert" className="text-destructive">
          {S.previewMissing(q.data.missing.join(", "))}
        </p>
      )}
      {q.data !== undefined && q.data.html !== null && (
        <>
          <p>
            <strong>{S.previewSubject}:</strong> {q.data.subject}
          </p>
          <MessageBodyFrame
            html={q.data.html}
            allowRemote
            onShowRemote={() => undefined}
            title={S.previewBody}
          />
        </>
      )}
    </section>
  );
}
