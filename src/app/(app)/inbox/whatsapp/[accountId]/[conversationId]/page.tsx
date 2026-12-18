import { TRPCError } from "@trpc/server";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import type { WhatsAppConversationDetail } from "@/features/whatsapp/types";
import { WhatsAppConversationClient } from "@/features/whatsapp/ui/WhatsAppConversationClient";
import { createContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";

const routeParams = z.object({ accountId: z.uuid(), conversationId: z.uuid() });

async function loadConversation(
  load: () => Promise<WhatsAppConversationDetail>,
): Promise<WhatsAppConversationDetail | null> {
  try {
    return await load();
  } catch (e) {
    if (e instanceof TRPCError && e.code === "NOT_FOUND") return null;
    throw e;
  }
}

export default async function WhatsAppConversationPage({
  params,
}: {
  params: Promise<{ accountId: string; conversationId: string }>;
}): Promise<React.ReactNode> {
  const ctx = await createContext();
  if (ctx.actor === null) redirect("/login");
  const parsed = routeParams.safeParse(await params);
  if (!parsed.success) notFound();
  const { accountId, conversationId } = parsed.data;
  const caller = createCaller(ctx);
  const detail = await loadConversation(() => caller.whatsapp.conversation({ conversationId }));
  if (detail === null || detail.conversation.accountId !== accountId) notFound();
  return <WhatsAppConversationClient conversationId={conversationId} initialData={detail} />;
}
