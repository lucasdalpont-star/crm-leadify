import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { WhatsAppEmptyPane } from "@/features/whatsapp/ui/WhatsAppEmptyPane";
import { createContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";

export default async function WhatsAppAccountPage({
  params,
}: {
  params: Promise<{ accountId: string }>;
}): Promise<React.ReactNode> {
  const ctx = await createContext();
  if (ctx.actor === null) redirect("/login");
  const { accountId } = await params;
  if (!z.uuid().safeParse(accountId).success) notFound();
  const accounts = await createCaller(ctx).whatsapp.accounts();
  if (!accounts.some((a) => a.id === accountId)) notFound();
  return <WhatsAppEmptyPane />;
}
