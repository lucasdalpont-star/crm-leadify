import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { env } from "@/config/env";
import {
  EMAIL_BULK_MAX_RECIPIENTS,
  EMAIL_BULK_NOTES,
  EMAIL_BULK_UNSUBSCRIBE_PATH,
  type EmailBulkCampaignStatus,
} from "@/constants/emailBulk";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { emailBulkCampaigns, emailBulkRecipients } from "@/db/schema";
import type { AuthUser } from "@/features/permissions/types";
import { err, ok, type Result } from "@/types/result";
import { getTemplate } from "../emailAuthoringReads";
import { mailboxAccessPredicate } from "../mailboxAccess";
import { buildMergeContext } from "../mergeContext";
import { type AudienceFilter, loadAudience } from "./audience";
import { type BulkSettings, findSummary, notFound } from "./reads";
import { composeBody, renderBulkMessage } from "./render";

export type BulkAction = "start" | "pause" | "resume" | "cancel";

const invalid = (message: string): AppError =>
  new AppError(ERROR_IDS.EMAIL_BULK_INVALID, message, {});

const badState = (message: string): AppError =>
  new AppError(ERROR_IDS.EMAIL_BULK_STATE, message, {});

export function unsubscribeUrl(token: string): string {
  return `${env.BASE_URL.replace(/\/+$/, "")}${EMAIL_BULK_UNSUBSCRIBE_PATH}/${token}`;
}

async function usableMailbox(
  db: Db,
  actorId: string,
  accountId: string,
  signal: AbortSignal,
): Promise<boolean> {
  const rows = await db.execute(sql`SELECT 1 FROM email_accounts a WHERE a.id = ${accountId}::uuid
    AND a.status = 'connected' AND a.provider IN ('imap', 'gmail')
    AND ${mailboxAccessPredicate(actorId)}`);
  signal.throwIfAborted();
  return rows.rows.length > 0;
}

export async function defaultSignatureHtml(
  db: Db,
  userId: string,
  signal: AbortSignal,
): Promise<string> {
  const rows = await db.execute(
    sql`SELECT body_html FROM signatures WHERE user_id = ${userId}::uuid AND is_default LIMIT 1`,
  );
  signal.throwIfAborted();
  return (rows.rows[0] as { body_html: string } | undefined)?.body_html ?? "";
}

export interface BulkPreview {
  subject: string | null;
  html: string | null;
  missing: string[];
  to: string;
}

export async function previewBulkMessage(
  db: Db,
  actor: AuthUser,
  args: AudienceFilter & { dealId: string },
  signal: AbortSignal,
): Promise<Result<BulkPreview, AppError>> {
  const template = await getTemplate(db, { id: args.templateId, actor }, signal);
  if (!template.ok) return template;
  const audience = await loadAudience(db, actor, args, signal);
  const member = audience.members.find((m) => m.dealId === args.dealId);
  if (member === undefined) return err(invalid("Este contato não está entre os destinatários."));
  const ctx = await buildMergeContext(
    db,
    {
      owner: actor,
      recipientEmail: member.email,
      explicitPersonId: member.personId,
      explicitDealId: member.dealId,
    },
    signal,
  );
  const rendered = renderBulkMessage(
    { subject: template.value.subject ?? "", bodyHtml: template.value.bodyHtml },
    ctx,
  );
  if (!rendered.ok)
    return ok({ subject: null, html: null, missing: rendered.missing, to: member.email });
  const signature = await defaultSignatureHtml(db, actor.id, signal);
  return ok({
    subject: rendered.subject,
    html: composeBody(rendered.html, signature, "#"),
    missing: [],
    to: member.email,
  });
}

export async function createBulkCampaign(
  db: Db,
  actor: AuthUser,
  args: AudienceFilter & {
    accountId: string;
    name: string;
    dealIds: string[];
    settings: BulkSettings;
  },
  signal: AbortSignal,
): Promise<Result<{ id: string }, AppError>> {
  if (!(await usableMailbox(db, actor.id, args.accountId, signal)))
    return err(invalid("Escolha uma caixa conectada à qual você tenha acesso."));
  const template = await getTemplate(db, { id: args.templateId, actor }, signal);
  if (!template.ok) return template;
  const subject = template.value.subject?.trim() ?? "";
  if (subject === "") return err(invalid("O modelo precisa ter um assunto."));
  const audience = await loadAudience(db, actor, args, signal);
  const chosen = new Set(args.dealIds);
  const members = audience.members.filter((m) => chosen.has(m.dealId));
  if (members.length === 0) return err(invalid("Nenhum destinatário selecionado."));
  if (members.length > EMAIL_BULK_MAX_RECIPIENTS)
    return err(invalid(`Selecione no máximo ${EMAIL_BULK_MAX_RECIPIENTS} destinatários por lote.`));
  const signatureHtml = await defaultSignatureHtml(db, actor.id, signal);
  const id = await db.transaction(async (tx) => {
    const [campaign] = await tx
      .insert(emailBulkCampaigns)
      .values({
        accountId: args.accountId,
        createdByUserId: actor.id,
        name: args.name,
        templateId: args.templateId,
        subject,
        bodyHtml: template.value.bodyHtml,
        signatureHtml,
        excluded: audience.excluded,
        ...args.settings,
      })
      .returning({ id: emailBulkCampaigns.id });
    const campaignId = (campaign as { id: string }).id;
    await tx.insert(emailBulkRecipients).values(
      members.map((m, position) => ({
        campaignId,
        position,
        personId: m.personId,
        dealId: m.dealId,
        email: m.email,
        name: m.name,
        unsubscribeToken: randomBytes(32).toString("base64url"),
      })),
    );
    return campaignId;
  });
  signal.throwIfAborted();
  return ok({ id });
}

const TRANSITIONS: Record<
  BulkAction,
  { from: EmailBulkCampaignStatus[]; to: EmailBulkCampaignStatus }
> = {
  start: { from: ["draft"], to: "sending" },
  pause: { from: ["sending"], to: "paused" },
  resume: { from: ["paused"], to: "sending" },
  cancel: { from: ["draft", "sending", "paused"], to: "canceled" },
};

export async function changeBulkState(
  db: Db,
  args: { actorId: string; campaignId: string; action: BulkAction },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const campaign = await findSummary(db, args.actorId, args.campaignId, signal);
  if (campaign === null) return err(notFound());
  const rule = TRANSITIONS[args.action];
  if (!rule.from.includes(campaign.status))
    return err(badState("O lote não está em um estado que permita esta ação."));
  await db.transaction(async (tx) => {
    const changed = await tx.execute(sql`UPDATE email_bulk_campaigns
      SET status = ${rule.to}::email_bulk_campaign_status,
        started_at = CASE WHEN ${args.action} = 'start' THEN now() ELSE started_at END,
        next_send_at = CASE WHEN ${rule.to} = 'sending' THEN NULL ELSE next_send_at END,
        finished_at = CASE WHEN ${rule.to} = 'canceled' THEN now() ELSE finished_at END,
        consecutive_failures = 0, last_note = NULL, updated_at = now()
      WHERE id = ${args.campaignId}::uuid AND status IN (${sql.join(
        rule.from.map((status) => sql`${status}::email_bulk_campaign_status`),
        sql`, `,
      )}) RETURNING id`);
    if (args.action === "cancel" && changed.rows.length > 0)
      await tx.execute(sql`UPDATE email_bulk_recipients SET status = 'skipped',
          error = ${EMAIL_BULK_NOTES.canceled}
        WHERE campaign_id = ${args.campaignId}::uuid AND status = 'pending'`);
  });
  signal.throwIfAborted();
  return ok(undefined);
}
