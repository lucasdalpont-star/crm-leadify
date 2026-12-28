"use client";

import { useState } from "react";
import {
  type TemplateDraft,
  TemplateDraftEditor,
} from "@/app/(app)/settings/email/TemplateDraftEditor";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { createTemplateAction, updateTemplateAction } from "@/features/email/authoringActions";
import { trpc } from "@/lib/trpc-client";
import { readCsrfToken } from "@/utils/csrfCookie";
import { BULK_EMAIL_STRINGS as S } from "./strings";

const EMPTY_DRAFT: TemplateDraft = { name: "", subject: "", bodyHtml: "", isShared: false };

export function BulkTemplateField({
  value,
  onChange,
}: {
  value: string;
  onChange: (templateId: string) => void;
}): React.ReactNode {
  const utils = trpc.useUtils();
  const templates = trpc.email.templates.list.useQuery().data ?? [];
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const edit = async (): Promise<void> => {
    const found = await utils.email.templates.get.fetch({ id: value });
    setDraft({ ...found, subject: found.subject ?? "", isShared: false });
  };

  const save = async (current: TemplateDraft): Promise<void> => {
    setError(null);
    if (current.name.trim() === "") {
      setNameError(S.templateNameRequired);
      return;
    }
    const patch = { name: current.name, subject: current.subject, bodyHtml: current.bodyHtml };
    let id = current.id;
    if (id === undefined) {
      const created = await createTemplateAction(readCsrfToken(), { ...patch, isShared: false });
      if (!created.ok) {
        setError(S.templateSaveFailed);
        return;
      }
      id = created.value.id;
    } else {
      const updated = await updateTemplateAction(readCsrfToken(), { id, patch });
      if (!updated.ok) {
        setError(S.templateSaveFailed);
        return;
      }
    }
    await utils.email.templates.invalidate();
    await utils.email.bulk.preview.invalidate();
    setDraft(null);
    onChange(id);
  };

  return (
    <div className="space-y-2 text-sm">
      <span>{S.template}</span>
      <Select
        ariaLabel={S.template}
        value={value}
        onChange={onChange}
        placeholder={S.choose}
        options={templates.map((t) => ({ value: t.id, label: t.name }))}
        triggerClassName="w-full"
      />
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setDraft(EMPTY_DRAFT)}>
          {S.newTemplate}
        </Button>
        {value !== "" && (
          <Button type="button" variant="outline" size="sm" onClick={() => void edit()}>
            {S.editTemplate}
          </Button>
        )}
      </div>
      {draft !== null && (
        <TemplateDraftEditor
          draft={draft}
          canShare={false}
          nameError={nameError}
          onChange={(next) => {
            setDraft(next);
            setNameError(null);
          }}
          onSave={() => void save(draft)}
          onCancel={() => setDraft(null)}
        />
      )}
      {error !== null && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
