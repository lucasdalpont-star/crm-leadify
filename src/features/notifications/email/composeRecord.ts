import { NOTIFICATION_EMAIL } from "@/constants/notificationEmailStrings";
import { formatCurrency } from "@/lib/formatCurrency";
import type { NotificationEmailContext } from "@/types/notificationEmail";
import type { ComposedEmail, DetailRow } from "./composeTypes";
import { excerptOf } from "./format";

const L = NOTIFICATION_EMAIL.labels;

type Payload = Record<string, unknown>;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function recordRows(ctx: NotificationEmailContext): DetailRow[] {
  return ctx.record === null ? [] : [{ label: L[ctx.record.kind], value: ctx.record.name }];
}

function rowIf(label: string, value: string | null): DetailRow[] {
  return value === null ? [] : [{ label, value }];
}

function excerptRows(ctx: NotificationEmailContext): DetailRow[] {
  if (ctx.excerpt === null) return [];
  return [{ label: L[ctx.excerpt.kind], value: excerptOf(ctx.excerpt.text) }];
}

export function composeDealClosed(
  ctx: NotificationEmailContext,
  recipientName: string,
  status: "won" | "lost",
): ComposedEmail {
  const name = ctx.record?.name ?? null;
  const actor = ctx.actorName;
  const value =
    ctx.dealValue === null ? null : formatCurrency(ctx.dealValue.amount, ctx.dealValue.currency);
  const statusWord = status === "won" ? "ganho" : "perdido";
  const fallbackSubject = status === "won" ? "Negócio ganho!" : "Negócio perdido";
  return {
    subject: name === null ? fallbackSubject : `Negócio ${statusWord}: ${name}`,
    intro:
      actor !== null && name !== null
        ? `${actor} marcou ${name} como ${statusWord}.`
        : `${recipientName}, um negócio foi marcado como ${statusWord}.`,
    rows: [...recordRows(ctx), ...rowIf(L.value, value === "" ? null : value)],
  };
}

export function composeDealUpdate(
  ctx: NotificationEmailContext,
  recipientName: string,
  payload: Payload,
): ComposedEmail {
  const name = ctx.record?.name ?? null;
  const actor = ctx.actorName;
  const named = actor !== null && name !== null;
  return {
    subject: named ? `${actor} atualizou ${name}` : "Um negócio que você acompanha foi atualizado",
    intro: named
      ? `${actor} atualizou ${name}.`
      : `${recipientName}, um negócio que você acompanha foi atualizado.`,
    rows: [...recordRows(ctx), ...rowIf(L.change, str(payload.changeSummary))],
  };
}

export function composeDealEmailReceived(
  ctx: NotificationEmailContext,
  recipientName: string,
): ComposedEmail {
  const name = ctx.record?.name ?? null;
  const received = ctx.receivedEmail;
  const emailSubject = received === null ? null : str(received.subject);
  const target = name ?? "um negócio";
  return {
    subject:
      emailSubject === null
        ? `Novo e-mail em ${target}`
        : `Novo e-mail em ${target}: ${emailSubject}`,
    intro: `${recipientName}, chegou um novo e-mail em um negócio que você acompanha.`,
    rows: [
      ...rowIf(L.from, received === null ? null : received.fromEmail),
      ...rowIf(L.subject, emailSubject),
      ...recordRows(ctx),
    ],
  };
}

export function composeMention(
  ctx: NotificationEmailContext,
  recipientName: string,
): ComposedEmail {
  const name = ctx.record?.name ?? null;
  const actor = ctx.actorName;
  return {
    subject:
      actor === null
        ? "Alguém mencionou você no CRM Leadify"
        : `${actor} mencionou você ${name === null ? "no CRM Leadify" : `em ${name}`}`,
    intro: actor === null ? `${recipientName}, alguém mencionou você.` : `${actor} mencionou você.`,
    rows: [...recordRows(ctx), ...excerptRows(ctx)],
  };
}

export function composeCommentReply(
  ctx: NotificationEmailContext,
  recipientName: string,
): ComposedEmail {
  const name = ctx.record?.name ?? null;
  const actor = ctx.actorName;
  return {
    subject:
      actor === null
        ? "Alguém respondeu ao seu comentário no CRM Leadify"
        : `${actor} respondeu a um comentário ${name === null ? "no CRM Leadify" : `em ${name}`}`,
    intro:
      actor === null
        ? `${recipientName}, alguém respondeu ao seu comentário.`
        : `${actor} respondeu ao seu comentário.`,
    rows: [...recordRows(ctx), ...excerptRows(ctx)],
  };
}

export function composeTracking(
  ctx: NotificationEmailContext,
  recipientName: string,
  kind: "open" | "click",
): ComposedEmail {
  const tracked = ctx.trackedEmail;
  const subjectLine = tracked?.subject ?? null;
  const base = kind === "open" ? "Seu e-mail foi aberto" : "Um link do seu e-mail foi clicado";
  const to = tracked === null || tracked.to.length === 0 ? null : tracked.to.join(", ");
  return {
    subject: subjectLine === null ? base : `${base}: ${subjectLine}`,
    intro:
      kind === "open"
        ? `${recipientName}, alguém abriu seu e-mail.`
        : `${recipientName}, alguém clicou em um link do seu e-mail.`,
    rows: [...rowIf(L.subject, subjectLine), ...rowIf(L.to, to)],
  };
}
