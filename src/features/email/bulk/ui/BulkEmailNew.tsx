"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select, type SelectOption } from "@/components/ui/Select";
import { EMAIL_BULK_NAME_MAX, EMAIL_BULK_SENDER_PROVIDERS } from "@/constants/emailBulk";
import { trpc } from "@/lib/trpc-client";
import { BulkPaceFields, DEFAULT_PACE, toSettings } from "./BulkPaceFields";
import { BulkPreview } from "./BulkPreview";
import { BulkRecipients } from "./BulkRecipients";
import { BulkTemplateField } from "./BulkTemplateField";
import { BULK_EMAIL_PATH, bulkEmailHref, BULK_EMAIL_STRINGS as S } from "./strings";

const ALL_OWNERS = "all";
const SENDERS: readonly string[] = EMAIL_BULK_SENDER_PROVIDERS;

function Field({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: SelectOption[];
}): React.ReactNode {
  return (
    <div className="space-y-1 text-sm">
      <span>{label}</span>
      <Select
        ariaLabel={label}
        value={value}
        onChange={onChange}
        placeholder={S.choose}
        options={options}
        triggerClassName="w-full"
      />
    </div>
  );
}

export function BulkEmailNew(): React.ReactNode {
  const router = useRouter();
  const mailboxes = (trpc.email.mailboxes.useQuery().data ?? []).filter(
    (m) => m.status === "connected" && SENDERS.includes(m.provider),
  );
  const pipelines = trpc.pipeline.list.useQuery().data ?? [];
  const owners = trpc.identity.assignableUsers.useQuery().data ?? [];
  const [name, setName] = useState("");
  const [accountId, setAccountId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [pipelineId, setPipelineId] = useState("");
  const [stageId, setStageId] = useState("");
  const [owner, setOwner] = useState(ALL_OWNERS);
  const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(new Set());
  const [pace, setPace] = useState(DEFAULT_PACE);
  const stages = pipelines.find((p) => p.id === pipelineId)?.stages ?? [];
  const ready = templateId !== "" && pipelineId !== "" && stageId !== "";
  const filter = {
    pipelineId,
    stageId,
    templateId,
    ownerId: owner === ALL_OWNERS ? null : owner,
  };
  const audience = trpc.email.bulk.audience.useQuery(filter, { enabled: ready });
  const create = trpc.email.bulk.create.useMutation({
    onSuccess: (r) => router.push(bulkEmailHref(r.id)),
  });
  const members = audience.data?.members ?? [];
  const chosen = members.filter((m) => !unchecked.has(m.dealId));

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <Link href={BULK_EMAIL_PATH} className="text-sm text-muted-foreground hover:underline">
        {S.back}
      </Link>
      <h1 className="text-lg font-semibold">{S.newBatch}</h1>
      <label htmlFor="bulk-email-name" className="block space-y-1 text-sm">
        <span>{S.name}</span>
        <Input
          id="bulk-email-name"
          value={name}
          maxLength={EMAIL_BULK_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <Field
        label={S.mailbox}
        value={accountId}
        onChange={setAccountId}
        options={mailboxes.map((m) => ({ value: m.id, label: m.emailAddress }))}
      />
      {mailboxes.length === 0 && <p className="text-xs text-muted-foreground">{S.noMailbox}</p>}
      <BulkTemplateField value={templateId} onChange={setTemplateId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{S.recipients}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label={S.pipeline}
            value={pipelineId}
            onChange={(next) => {
              setPipelineId(next);
              setStageId("");
            }}
            options={pipelines.map((p) => ({ value: p.id, label: p.name }))}
          />
          <Field
            label={S.stage}
            value={stageId}
            onChange={setStageId}
            options={stages.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Field
            label={S.owner}
            value={owner}
            onChange={setOwner}
            options={[
              { value: ALL_OWNERS, label: S.allOwners },
              ...owners.map((u) => ({ value: u.id, label: u.name })),
            ]}
          />
        </div>
        {!ready && <p className="text-xs text-muted-foreground">{S.filtersHint}</p>}
        {ready && audience.isError && <p role="alert">{S.loadFailed}</p>}
        {ready && audience.isLoading && <p className="text-sm">{S.loading}</p>}
        {audience.data !== undefined && (
          <BulkRecipients
            members={members}
            excluded={audience.data.excluded}
            unchecked={unchecked}
            onChange={setUnchecked}
          />
        )}
      </fieldset>
      {ready && <BulkPreview filter={filter} members={chosen} />}
      <BulkPaceFields value={pace} onChange={setPace} />
      {create.isError && (
        <p role="alert" className="text-sm text-destructive">
          {create.error.message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{S.createHint}</p>
      <Button
        disabled={!ready || accountId === "" || chosen.length === 0 || create.isPending}
        onClick={() =>
          create.mutate({
            ...filter,
            accountId,
            name: name.trim() === "" ? `${S.newBatch} ${chosen.length}` : name.trim(),
            dealIds: chosen.map((m) => m.dealId),
            settings: toSettings(pace),
          })
        }
      >
        {create.isPending ? S.creating : S.create}
      </Button>
    </div>
  );
}
