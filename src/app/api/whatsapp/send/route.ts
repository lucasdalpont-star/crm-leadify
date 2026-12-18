import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { WHATSAPP_SEND_TIMEOUT_MS } from "@/constants/whatsapp";
import { db } from "@/db/client";
import { CSRF_COOKIE, validateCsrf } from "@/features/auth/csrf";
import { makeMediaStorageClient } from "@/features/files/storage";
import { sendWhatsAppMessage } from "@/features/whatsapp/send";
import { httpStatusFor, parseSendForm } from "@/features/whatsapp/sendRoute";
import { evolutionClientFromEnv } from "@/features/whatsapp/settings";
import { checkRateLimitForKey, tooManyRequestsResponse } from "@/server/rateLimitGuard";
import { createContext } from "@/server/trpc/context";

const CSRF_HEADER = "x-csrf-token";

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest): Promise<Response> {
  const { actor } = await createContext();
  if (actor === null) return json({ error: "unauthorized" }, 401);
  const csrf = validateCsrf({
    cookieToken: (await cookies()).get(CSRF_COOKIE)?.value ?? null,
    headerToken: req.headers.get(CSRF_HEADER),
    origin: req.headers.get("origin"),
    host: req.headers.get("host"),
    secFetchSite: req.headers.get("sec-fetch-site"),
  });
  if (!csrf.ok) return json({ error: "csrf" }, 403);
  const limit = checkRateLimitForKey("whatsappSend", actor.id);
  if (!limit.allowed) return tooManyRequestsResponse(limit);
  const evo = evolutionClientFromEnv();
  if (evo === null) return json({ error: "disabled" }, 503);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "invalid form" }, 400);
  }
  const input = await parseSendForm(form);
  if (!input.ok) return json({ error: input.error.id }, httpStatusFor(input.error));
  const result = await sendWhatsAppMessage(
    { db, evo, storage: makeMediaStorageClient() },
    actor,
    input.value,
    AbortSignal.timeout(WHATSAPP_SEND_TIMEOUT_MS),
  );
  if (!result.ok) return json({ error: result.error.id }, httpStatusFor(result.error));
  return json(result.value, 200);
}
