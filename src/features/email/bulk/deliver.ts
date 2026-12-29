import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  EMAIL_BULK_MAX_CONSECUTIVE_FAILURES,
  EMAIL_BULK_NOTES,
  EMAIL_BULK_SEND_TIMEOUT_MS,
} from "@/constants/emailBulk";
import type { Db } from "@/db/client";
import { hydrateActor } from "@/server/hydrateActor";
import { canSeeLinkedPerson } from "../emailVisibility";
import { canUseMailbox } from "../mailboxAccess";
import { buildMergeContext } from "../mergeContext";
import type { MailProvider, ProviderSendOutcome } from "../provider/types";
import { sendEmail } from "../send";
import { normalizeBulkEmail } from "./audience";
import { attemptFor, type BulkEngineDeps, type Claimed, markFailed, markSent } from "./claim";
import { type BulkFailureKind, classifyBulkFailure } from "./failure";
import { composeBody, renderBulkMessage } from "./render";
import { unsubscribeUrl } from "./store";
import { suppressEmail } from "./unsubscribe";

async function markSkipped(db: Db, recipient: Claimed, note: string): Promise<void> {
  await db.execute(sql`UPDATE email_bulk_recipients SET status = 'skipped', error = ${note},
      attempted_at = NULL WHERE id = ${recipient.id}::uuid`);
  await db.execute(sql`UPDATE email_bulk_campaigns SET next_send_at = NULL
    WHERE id = ${recipient.campaignId}::uuid`);
}

async function releaseRecipient(db: Db, recipient: Claimed): Promise<void> {
  await db.execute(sql`DELETE FROM email_send_attempts
    WHERE account_id = ${recipient.accountId}::uuid
      AND idempotency_key = ${recipient.idempotencyKey}::uuid AND status <> 'sent'`);
  await db.execute(sql`UPDATE email_bulk_recipients r SET
      status = CASE WHEN c.status = 'canceled' THEN 'skipped'::email_bulk_recipient_status
        ELSE 'pending'::email_bulk_recipient_status END,
      error = CASE WHEN c.status = 'canceled' THEN ${EMAIL_BULK_NOTES.canceled} ELSE NULL END,
      attempted_at = NULL, claimed_at = NULL, idempotency_key = ${randomUUID()}::uuid
    FROM email_bulk_campaigns c WHERE c.id = r.campaign_id AND r.id = ${recipient.id}::uuid`);
}

async function pauseMailbox(db: Db, accountId: string, note: string): Promise<void> {
  await db.execute(sql`UPDATE email_bulk_campaigns SET status = 'paused', last_note = ${note},
      updated_at = now() WHERE account_id = ${accountId}::uuid AND status = 'sending'`);
}

async function recordFailure(db: Db, campaignId: string): Promise<void> {
  await db.execute(sql`UPDATE email_bulk_campaigns SET
      consecutive_failures = consecutive_failures + 1,
      status = CASE WHEN status = 'sending'
          AND consecutive_failures + 1 >= ${EMAIL_BULK_MAX_CONSECUTIVE_FAILURES}
        THEN 'paused'::email_bulk_campaign_status ELSE status END,
      last_note = CASE WHEN consecutive_failures + 1 >= ${EMAIL_BULK_MAX_CONSECUTIVE_FAILURES}
        THEN ${EMAIL_BULK_NOTES.failures} ELSE last_note END,
      updated_at = now() WHERE id = ${campaignId}::uuid`);
}

async function skipReason(db: Db, recipient: Claimed): Promise<string | null> {
  if (normalizeBulkEmail(recipient.email) === null) return EMAIL_BULK_NOTES.invalidEmail;
  const suppressed = await db.execute(
    sql`SELECT reason FROM email_bulk_suppressions WHERE email = ${recipient.email}`,
  );
  const reason = (suppressed.rows[0] as { reason: string } | undefined)?.reason;
  if (reason !== undefined)
    return reason === "bounce" ? EMAIL_BULK_NOTES.bounced : EMAIL_BULK_NOTES.unsubscribed;
  const contacted = await db.execute(sql`SELECT 1 FROM email_bulk_recipients r
    JOIN email_bulk_campaigns c ON c.id = r.campaign_id
    WHERE c.template_id = ${recipient.templateId}::uuid AND r.email = ${recipient.email}
      AND r.id <> ${recipient.id}::uuid AND (r.status = 'sent' OR r.delivery_uncertain) LIMIT 1`);
  return contacted.rows.length > 0 ? EMAIL_BULK_NOTES.contacted : null;
}

type Failure = Exclude<ProviderSendOutcome, { kind: "sent" }>;

function observed(provider: MailProvider, onFailure: (f: Failure) => void): MailProvider {
  return {
    ...provider,
    send: async (args) => {
      const result = await provider.send(args);
      if (result.ok && result.value.kind !== "sent") onFailure(result.value);
      return result;
    },
  };
}

async function pauseAndRelease(db: Db, recipient: Claimed, note: string): Promise<void> {
  await releaseRecipient(db, recipient);
  await pauseMailbox(db, recipient.accountId, note);
}

async function settleFailure(
  db: Db,
  recipient: Claimed,
  kind: BulkFailureKind,
  signal: AbortSignal,
): Promise<void> {
  if (kind === "auth") return pauseAndRelease(db, recipient, EMAIL_BULK_NOTES.auth);
  if (kind === "limit") return pauseAndRelease(db, recipient, EMAIL_BULK_NOTES.limit);
  const uncertain = kind === "uncertain";
  await markFailed(
    db,
    recipient.id,
    uncertain ? EMAIL_BULK_NOTES.uncertain : EMAIL_BULK_NOTES.rejected,
    uncertain,
  );
  if (kind === "invalid_address") await suppressEmail(db, recipient.email, "bounce", signal);
  await recordFailure(db, recipient.campaignId);
}

export async function deliver(
  deps: BulkEngineDeps,
  recipient: Claimed,
): Promise<"skipped" | "done"> {
  const { db } = deps;
  const signal = AbortSignal.timeout(EMAIL_BULK_SEND_TIMEOUT_MS);
  const reason = await skipReason(db, recipient);
  if (reason !== null) {
    await markSkipped(db, recipient, reason);
    return "skipped";
  }
  const actor = await hydrateActor(db, recipient.actorId, signal);
  if (actor === null || !(await canUseMailbox(db, recipient.accountId, actor.id, signal))) {
    await pauseAndRelease(db, recipient, EMAIL_BULK_NOTES.mailbox);
    return "done";
  }
  if (!(await canSeeLinkedPerson(db, actor, recipient.personId, signal))) {
    await markSkipped(db, recipient, EMAIL_BULK_NOTES.hidden);
    return "skipped";
  }
  const ctx = await buildMergeContext(
    db,
    {
      owner: actor,
      recipientEmail: recipient.email,
      explicitPersonId: recipient.personId,
      explicitDealId: recipient.dealId,
    },
    signal,
  );
  const rendered = renderBulkMessage(recipient, ctx);
  if (!rendered.ok) {
    await markSkipped(db, recipient, `${EMAIL_BULK_NOTES.missing}: ${rendered.missing.join(", ")}`);
    return "skipped";
  }
  const provider = await deps.resolveProvider(recipient.accountId, signal);
  if (!provider.ok) {
    await pauseAndRelease(db, recipient, EMAIL_BULK_NOTES.mailbox);
    return "done";
  }
  const failures: Failure[] = [];
  const url = unsubscribeUrl(recipient.unsubscribeToken);
  await sendEmail(db, {
    actorId: actor.id,
    actorType: actor.type,
    actorGroupIds: actor.groupIds,
    provider: observed(provider.value, (failure) => failures.push(failure)),
    storage: deps.storage,
    listUnsubscribeUrl: url,
    input: {
      accountId: recipient.accountId,
      idempotencyKey: recipient.idempotencyKey,
      to: [recipient.email],
      subject: rendered.subject,
      bodyHtml: composeBody(rendered.html, recipient.signatureHtml, url),
      linkPersonId: recipient.personId,
      linkDealId: recipient.dealId,
      trackOpens: true,
    },
    signal,
  });
  const attempt = await attemptFor(db, recipient.accountId, recipient.idempotencyKey);
  if (attempt?.status === "sent") {
    await markSent(db, recipient, attempt.provider_message_id, deps.now());
    await db.execute(sql`UPDATE email_bulk_campaigns SET consecutive_failures = 0
      WHERE id = ${recipient.campaignId}::uuid`);
    return "done";
  }
  const failure = failures[0];
  if (failure !== undefined)
    await settleFailure(db, recipient, classifyBulkFailure(failure), signal);
  else if (attempt !== undefined && attempt.send_started_at !== null)
    await settleFailure(db, recipient, "uncertain", signal);
  else await pauseAndRelease(db, recipient, EMAIL_BULK_NOTES.mailbox);
  return "done";
}
