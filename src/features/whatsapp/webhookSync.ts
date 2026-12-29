import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import type { EvolutionClient } from "./evolutionClient";

export async function syncWhatsAppWebhooks(
  deps: {
    db: Db;
    evo: EvolutionClient;
    webhookUrlFor: (accountId: string, secret: string) => string | null;
  },
  signal: AbortSignal,
): Promise<void> {
  const rows = await deps.db.execute(
    sql`SELECT id, instance_name, webhook_secret FROM whatsapp_accounts`,
  );
  signal.throwIfAborted();
  const accounts = rows.rows as { id: string; instance_name: string; webhook_secret: string }[];
  for (const account of accounts) {
    const webhookUrl = deps.webhookUrlFor(account.id, account.webhook_secret);
    if (webhookUrl === null) continue;
    const set = await deps.evo.setWebhook(
      { instanceName: account.instance_name, webhookUrl },
      signal,
    );
    if (!set.ok) console.error("[whatsapp/webhook] resubscribe failed:", set.error.id);
  }
}
