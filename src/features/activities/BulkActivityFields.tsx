"use client";
import { CalendarClock, Clock, MapPin, StickyNote, User, Video } from "lucide-react";
import type React from "react";
import { Combobox, type ComboboxOption } from "@/components/ui/Combobox";
import { Input } from "@/components/ui/Input";
import { Select, type SelectOption } from "@/components/ui/Select";
import { ACTIVITY_PRIORITIES, ACTIVITY_PRIORITY_KEYS } from "@/constants/activityPriorities";
import { FIELD_INPUT } from "@/constants/formStyles";
import { ComposerDisclosureField } from "@/features/deal-workspace/composer/ComposerDisclosureField";
import { ComposerFieldRow } from "@/features/deal-workspace/composer/ComposerFieldRow";
import { DateRangeRow } from "@/features/deal-workspace/composer/DateRangeRow";
import { TypeIconRail } from "@/features/deal-workspace/composer/TypeIconRail";
import { VideoCallField } from "@/features/deal-workspace/composer/VideoCallField";
import { RichTextBody } from "@/features/email/composer/RichTextBodyLazy";
import { BULK_ASSIGNEE_PER_RECORD, type BulkActivityTarget } from "./bulkActivityCopy";
import type { useBulkActivityForm } from "./useBulkActivityForm";

const ICON = "h-4 w-4";
const NO_PRIORITY_LABEL = "Sem prioridade";

export function BulkActivityFields({
  target,
  form,
}: {
  target: BulkActivityTarget;
  form: ReturnType<typeof useBulkActivityForm>;
}): React.ReactNode {
  return (
    <>
      <Input
        aria-label="Assunto"
        value={form.subjectValue}
        onChange={(e) => form.setSubject(e.target.value)}
        placeholder="Assunto"
      />
      <TypeIconRail types={form.types} value={form.effectiveTypeId} onChange={form.setTypeId} />

      <ComposerFieldRow icon={<Clock className={ICON} />}>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeRow
            startDate={form.startDate}
            onStartDate={form.setStartDate}
            startTime={form.startTime}
            onStartTime={form.setStartTime}
            endTime={form.endTime}
            onEndTime={form.setEndTime}
            endDate={form.endDate}
            onEndDate={form.setEndDate}
            assigneeId={form.assigneeId}
          />
        </div>
      </ComposerFieldRow>

      <ComposerFieldRow icon={<CalendarClock className={ICON} />}>
        <div className="w-48">
          <Select
            ariaLabel="Prioridade"
            value={form.priority}
            onChange={form.setPriority}
            placeholder={NO_PRIORITY_LABEL}
            options={[
              { value: "", label: NO_PRIORITY_LABEL },
              ...ACTIVITY_PRIORITY_KEYS.map<SelectOption>((k) => ({
                value: k,
                label: ACTIVITY_PRIORITIES[k].name,
              })),
            ]}
          />
        </div>
      </ComposerFieldRow>

      <ComposerFieldRow icon={<MapPin className={ICON} />}>
        <ComposerDisclosureField label="Local" hasValue={form.location !== ""}>
          <input
            aria-label="Local"
            value={form.location}
            onChange={(e) => form.setLocation(e.target.value)}
            placeholder="Adicionar local"
            className={FIELD_INPUT}
          />
        </ComposerDisclosureField>
      </ComposerFieldRow>

      <ComposerFieldRow icon={<Video className={ICON} />}>
        <ComposerDisclosureField label="Chamada de vídeo" hasValue={form.videoCallUrl !== ""}>
          <VideoCallField value={form.videoCallUrl} onChange={form.setVideoCallUrl} />
        </ComposerDisclosureField>
      </ComposerFieldRow>

      <ComposerFieldRow icon={<StickyNote className={ICON} />} iconAlign="top">
        <div className="overflow-hidden rounded-md border bg-warning/10">
          <RichTextBody
            html={form.note}
            onChange={form.setNote}
            contentClassName="bg-transparent"
          />
        </div>
      </ComposerFieldRow>

      <ComposerFieldRow icon={<User className={ICON} />}>
        <Combobox
          ariaLabel="Responsável"
          value={form.assigneeId}
          onChange={form.setAssigneeId}
          placeholder={BULK_ASSIGNEE_PER_RECORD[target]}
          options={[
            { value: "", label: BULK_ASSIGNEE_PER_RECORD[target] },
            ...form.owners.map<ComboboxOption>((u) => ({
              value: u.id,
              label: u.name,
              avatarName: u.name,
              avatarUrl: u.avatarUrl ?? null,
            })),
          ]}
        />
      </ComposerFieldRow>
    </>
  );
}
