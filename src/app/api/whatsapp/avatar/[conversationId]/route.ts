import type { NextRequest } from "next/server";
import { z } from "zod";
import { WHATSAPP_READ_TIMEOUT_MS } from "@/constants/whatsapp";
import { db } from "@/db/client";
import { makeMediaStorageClient } from "@/features/files/storage";
import { serveAvatar } from "@/features/whatsapp/avatarServe";
import { createContext } from "@/server/trpc/context";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ conversationId: string }> },
): Promise<Response> {
  const params = z.object({ conversationId: z.uuid() }).safeParse(await ctx.params);
  if (!params.success) return new Response("Not found", { status: 404 });
  const { actor } = await createContext();
  if (actor === null) return new Response("Unauthorized", { status: 401 });
  return serveAvatar(
    { db, storage: makeMediaStorageClient() },
    actor.id,
    params.data.conversationId,
    AbortSignal.timeout(WHATSAPP_READ_TIMEOUT_MS),
  );
}
