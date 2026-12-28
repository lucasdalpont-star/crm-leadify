import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { findUnsubscribeEmail, unsubscribeByToken } from "@/features/email/bulk/unsubscribe";
import { unsubscribePage } from "@/features/email/bulk/unsubscribePage";

const TIMEOUT_MS = 5000;

interface Context {
  params: Promise<{ token: string }>;
}

export async function GET(_req: NextRequest, ctx: Context): Promise<Response> {
  const { token } = await ctx.params;
  const email = await findUnsubscribeEmail(db, token, AbortSignal.timeout(TIMEOUT_MS));
  return unsubscribePage(email === null ? "invalid" : "confirm");
}

export async function POST(_req: NextRequest, ctx: Context): Promise<Response> {
  const { token } = await ctx.params;
  const done = await unsubscribeByToken(db, token, AbortSignal.timeout(TIMEOUT_MS));
  return unsubscribePage(done ? "done" : "invalid");
}
