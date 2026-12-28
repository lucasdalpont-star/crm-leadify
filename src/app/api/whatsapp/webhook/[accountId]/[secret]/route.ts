import { after, type NextRequest } from "next/server";
import { z } from "zod";
import { WHATSAPP_WEBHOOK_TIMEOUT_MS } from "@/constants/whatsapp";
import { db } from "@/db/client";
import { makeMediaStorageClient } from "@/features/files/storage";
import { evolutionClientFromEnv } from "@/features/whatsapp/settings";
import {
  loadWebhookAccount,
  processWebhook,
  runMediaJobs,
} from "@/features/whatsapp/webhookHandler";
import { secretMatches } from "@/utils/secretMatches";

const paramsSchema = z.object({ accountId: z.uuid(), secret: z.string().min(8).max(200) });

const notFound = (): Response => new Response("Not found", { status: 404 });

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ accountId: string; secret: string }> },
): Promise<Response> {
  const params = paramsSchema.safeParse(await ctx.params);
  if (!params.success) return notFound();
  const signal = AbortSignal.timeout(WHATSAPP_WEBHOOK_TIMEOUT_MS);
  const account = await loadWebhookAccount(db, params.data.accountId, signal);
  if (account === null || !secretMatches(account.webhookSecret, params.data.secret))
    return notFound();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  try {
    const outcome = await processWebhook(db, account, body, signal);
    const evo = evolutionClientFromEnv();
    if (outcome.mediaJobs.length > 0 && evo !== null)
      after(() =>
        runMediaJobs({ db, storage: makeMediaStorageClient(), evo }, outcome.mediaJobs, signal),
      );
  } catch (e) {
    signal.throwIfAborted();
    console.error("[whatsapp/webhook] processing failed:", e instanceof Error ? e.name : "unknown");
    return new Response("Error", { status: 500 });
  }
  return new Response("ok", { status: 200 });
}
