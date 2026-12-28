import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { findAccount } from "@/features/telephony/accounts";
import { WEBHOOK_PROCESS_TIMEOUT_MS } from "@/features/telephony/constants";
import { recordHangup } from "@/features/telephony/webhook";
import { secretMatches } from "@/utils/secretMatches";

const paramsSchema = z.object({ userId: z.uuid(), secret: z.string().min(8).max(200) });

const notFound = (): Response => new Response("Not found", { status: 404 });

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ userId: string; secret: string }> },
): Promise<Response> {
  const params = paramsSchema.safeParse(await ctx.params);
  if (!params.success) return notFound();
  const signal = AbortSignal.timeout(WEBHOOK_PROCESS_TIMEOUT_MS);
  const account = await findAccount(db, params.data.userId, signal);
  if (account === null || !secretMatches(account.webhookSecret, params.data.secret))
    return notFound();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  try {
    await recordHangup(db, params.data.userId, body, signal);
  } catch (e) {
    signal.throwIfAborted();
    console.error(
      "[telephony/webhook] processing failed:",
      e instanceof Error ? e.name : "unknown",
    );
    return new Response("Error", { status: 500 });
  }
  return new Response("ok", { status: 200 });
}
