import { notFound } from "next/navigation";
import { z } from "zod";
import { BulkCampaignReport } from "@/features/whatsapp/ui/bulk/BulkCampaignReport";

export default async function WhatsAppBulkCampaignPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}): Promise<React.ReactNode> {
  const { campaignId } = await params;
  if (!z.uuid().safeParse(campaignId).success) notFound();
  return <BulkCampaignReport campaignId={campaignId} />;
}
