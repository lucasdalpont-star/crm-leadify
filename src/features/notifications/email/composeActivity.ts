import { NOTIFICATION_EMAIL } from "@/constants/notificationEmailStrings";
import type { EmailActivityFacts, NotificationEmailContext } from "@/types/notificationEmail";
import type { ComposedEmail, DetailRow } from "./composeTypes";
import { excerptOf, formatDue } from "./format";

const L = NOTIFICATION_EMAIL.labels;

function activityPhrase(typeName: string | null): string {
  return typeName === null ? "uma atividade" : `uma atividade do tipo ${typeName.toLowerCase()}`;
}

function optionalRow(label: string, value: string | null): DetailRow[] {
  return value === null || value.trim() === "" ? [] : [{ label, value }];
}

export function activityRows(a: EmailActivityFacts, timeZone: string | null): DetailRow[] {
  return [
    { label: a.typeName ?? L.activity, value: a.subject },
    ...optionalRow(L.due, a.dueAt === null ? null : formatDue(a.dueAt, a.allDay, timeZone)),
    ...optionalRow(L.location, a.location),
    ...optionalRow(L.deal, a.dealTitle),
    ...optionalRow(L.person, a.personName),
    ...optionalRow(L.organization, a.orgName),
    ...optionalRow(L.note, a.note === null ? null : excerptOf(a.note)),
  ];
}

export function composeActivityAssigned(
  ctx: NotificationEmailContext,
  recipientName: string,
): ComposedEmail {
  const a = ctx.activity;
  const actor = ctx.actorName;
  return {
    subject:
      a === null
        ? "Uma atividade foi atribuída a você no CRM Leadify"
        : `${actor ?? NOTIFICATION_EMAIL.someone} atribuiu a você ${activityPhrase(a.typeName)}: ${a.subject}`,
    intro:
      actor === null
        ? `${recipientName}, uma atividade foi atribuída a você.`
        : `${actor} atribuiu uma atividade a você.`,
    rows: a === null ? [] : activityRows(a, ctx.timeZone),
  };
}

export function composeActivityReminder(
  ctx: NotificationEmailContext,
  recipientName: string,
  payload: Record<string, unknown>,
): ComposedEmail {
  const a = ctx.activity;
  const fromPayload = typeof payload.subject === "string" ? payload.subject : null;
  const activitySubject = a?.subject ?? fromPayload ?? NOTIFICATION_EMAIL.activity;
  return {
    subject: `Lembrete: ${activitySubject} vence em breve`,
    intro: `${recipientName}, sua atividade "${activitySubject}" vence em breve.`,
    rows: a === null ? [] : activityRows(a, ctx.timeZone),
  };
}
