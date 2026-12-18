import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { WHATSAPP_READ_TIMEOUT_MS } from "@/constants/whatsapp";
import { db } from "@/db/client";
import { makeMediaStorageClient } from "@/features/files/storage";
import { resolveMediaForActor } from "@/features/whatsapp/mediaAccess";
import { createContext } from "@/server/trpc/context";

const DOCUMENT_FALLBACK_NAME = "arquivo";
const UNSAFE_FILENAME_CHARS = /["\\\r\n]/g;

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ messageId: string }> },
): Promise<Response> {
  const params = z.object({ messageId: z.uuid() }).safeParse(await ctx.params);
  if (!params.success) return new Response("Not found", { status: 404 });
  const { actor } = await createContext();
  if (actor === null) return new Response("Unauthorized", { status: 401 });
  const signal = AbortSignal.timeout(WHATSAPP_READ_TIMEOUT_MS);
  const media = await resolveMediaForActor(
    db,
    { actorId: actor.id, messageId: params.data.messageId },
    signal,
  );
  if (media === null) return new Response("Not found", { status: 404 });
  const storage = makeMediaStorageClient();
  const url =
    media.type === "document"
      ? await storage.presignGet(
          media.key,
          (media.name ?? DOCUMENT_FALLBACK_NAME).replace(UNSAFE_FILENAME_CHARS, ""),
          signal,
        )
      : await storage.presignGetInline(media.key, media.mime, signal);
  if (!url.ok) return new Response("Not found", { status: 404 });
  const res = NextResponse.redirect(url.value, 302);
  res.headers.set("cache-control", "private, no-store");
  return res;
}
