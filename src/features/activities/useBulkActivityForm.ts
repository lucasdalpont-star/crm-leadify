"use client";
import { useRef, useState } from "react";
import { BULK_ACTIVITY_MAX_RECORDS } from "@/constants/bulkActivity";
import { actionFailureMessage, settleAction } from "@/lib/actionFailure";
import { trpc } from "@/lib/trpc-client";
import { readCsrfToken } from "@/utils/csrfCookie";
import { composeDueAt, composeDueAtIso, deriveDurationMinutes } from "./activityTime";
import { BULK_ACTIVITY_CREATE_COPY, type BulkActivityTarget } from "./bulkActivityCopy";
import type { BulkActivityFailure } from "./bulkCreate";
import { bulkCreateActivitiesAction } from "./bulkCreateAction";
import { isBlankHtml } from "./isBlankHtml";
import { useInvalidateActivityLists } from "./useInvalidateActivityLists";

export interface BulkActivityReport {
  created: number;
  failures: BulkActivityFailure[];
}

function todayLocal(): string {
  const d = new Date();
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function useBulkActivityForm({
  target,
  ids,
  onCreated,
}: {
  target: BulkActivityTarget;
  ids: string[];
  onCreated: () => void;
}) {
  const types = trpc.activities.listTypes.useQuery().data ?? [];
  const owners = trpc.identity.assignableUsers.useQuery().data ?? [];
  const invalidateActivityLists = useInvalidateActivityLists();
  const submitting = useRef(false);

  const [typeId, setTypeId] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [priority, setPriority] = useState("");
  const [startDate, setStartDate] = useState(todayLocal);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [location, setLocation] = useState("");
  const [videoCallUrl, setVideoCallUrl] = useState("");
  const [note, setNote] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [report, setReport] = useState<BulkActivityReport | null>(null);

  const effectiveTypeId = typeId === "" ? (types[0]?.id ?? "") : typeId;
  const subjectValue = subject ?? types.find((t) => t.id === effectiveTypeId)?.name ?? "";

  function validationError(): string | null {
    if (subjectValue.trim() === "") return "O assunto é obrigatório";
    if (effectiveTypeId === "") return "Tipo de atividade indisponível";
    if (startDate === "") return "A data de vencimento é obrigatória";
    if (ids.length > BULK_ACTIVITY_MAX_RECORDS) {
      return `Selecione no máximo ${BULK_ACTIVITY_MAX_RECORDS} por vez`;
    }
    return null;
  }

  async function send(): Promise<void> {
    const due = composeDueAt(startDate, startTime);
    const r = await settleAction(() =>
      bulkCreateActivitiesAction(
        {
          target,
          ids,
          assigneeId: assigneeId === "" ? null : assigneeId,
          activity: {
            typeId: effectiveTypeId,
            subject: subjectValue.trim(),
            priority: priority === "" ? null : priority,
            dueAt: due.iso,
            allDay: due.allDay,
            endAt: endDate === "" ? null : composeDueAtIso(endDate, endTime),
            durationMinutes: deriveDurationMinutes(startTime, endTime),
            location: location.trim() === "" ? null : location.trim(),
            note: isBlankHtml(note) ? null : note,
            videoCallUrl: videoCallUrl === "" ? null : videoCallUrl,
          },
        },
        readCsrfToken(),
      ),
    );
    if (!r.ok) {
      setError(actionFailureMessage(BULK_ACTIVITY_CREATE_COPY, r.error));
      return;
    }
    setReport({ created: r.created, failures: r.failures });
    if (r.created > 0) {
      onCreated();
      await invalidateActivityLists();
    }
  }

  async function submit(): Promise<void> {
    if (submitting.current || report !== null) return;
    const invalid = validationError();
    setError(invalid);
    if (invalid !== null) return;
    submitting.current = true;
    setPending(true);
    try {
      await send();
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return {
    types,
    owners,
    effectiveTypeId,
    setTypeId,
    subjectValue,
    setSubject,
    priority,
    setPriority,
    startDate,
    setStartDate,
    startTime,
    setStartTime,
    endTime,
    setEndTime,
    endDate,
    setEndDate,
    location,
    setLocation,
    videoCallUrl,
    setVideoCallUrl,
    note,
    setNote,
    assigneeId,
    setAssigneeId,
    error,
    pending,
    report,
    submit,
  };
}
