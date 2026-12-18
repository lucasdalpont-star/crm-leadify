import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import type { MediaStorageClient } from "@/features/files/storage";
import type { EvolutionClient } from "./evolutionClient";
import { applyConnection, applyStatuses, ingestMessages, touchAccountEvent } from "./ingest";
import { autoLinkConversation } from "./linking";
import { type MediaJob, storeInboundMedia } from "./media";
import { rememberQr } from "./qrCache";
import { parseWebhook } from "./webhookParser";

export interface WebhookAccount {
  id: string;
  instanceName: string;
  webhookSecret: string;
}

export function secretMatches(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  const sameLength = a.length === b.length;
  const equal = timingSafeEqual(a, sameLength ? b : a);
  return sameLength && equal;
}

export async function loadWebhookAccount(
  db: Db,
  accountId: string,
  signal: AbortSignal,
): Promise<WebhookAccount | null> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT id, instance_name, webhook_secret
    FROM whatsapp_accounts WHERE id = ${accountId}::uuid`);
  signal.throwIfAborted();
  const row = rows.rows[0] as
    | { id: string; instance_name: string; webhook_secret: string }
    | undefined;
  return row === undefined
    ? null
    : { id: row.id, instanceName: row.instance_name, webhookSecret: row.webhook_secret };
}

export interface WebhookOutcome {
  mediaJobs: MediaJob[];
}

export async function processWebhook(
  db: Db,
  account: WebhookAccount,
  body: unknown,
  signal: AbortSignal,
): Promise<WebhookOutcome> {
  const parsed = parseWebhook(body);
  await touchAccountEvent(db, account, signal);
  switch (parsed.kind) {
    case "messages": {
      const result = await ingestMessages(db, account, parsed.messages, signal);
      for (const conversationId of result.conversationsToLink) {
        try {
          await autoLinkConversation(db, conversationId, signal);
        } catch (e) {
          signal.throwIfAborted();
          console.error(
            "[whatsapp/webhook] auto link failed:",
            e instanceof Error ? e.name : "unknown",
          );
        }
      }
      return { mediaJobs: result.mediaJobs };
    }
    case "statuses":
      await applyStatuses(db, account, parsed.updates, signal);
      return { mediaJobs: [] };
    case "connection":
      await applyConnection(db, account, parsed.state, parsed.wuid, signal);
      return { mediaJobs: [] };
    case "qr":
      if (parsed.base64 !== null) rememberQr(account.id, parsed.base64);
      return { mediaJobs: [] };
    case "ignored":
      return { mediaJobs: [] };
  }
}

export async function runMediaJobs(
  deps: { db: Db; storage: MediaStorageClient; evo: EvolutionClient },
  jobs: MediaJob[],
  signal: AbortSignal,
): Promise<void> {
  for (const job of jobs) {
    try {
      await storeInboundMedia(deps, job, signal);
    } catch (e) {
      signal.throwIfAborted();
      console.error("[whatsapp/media] store failed:", e instanceof Error ? e.name : "unknown");
    }
  }
}
