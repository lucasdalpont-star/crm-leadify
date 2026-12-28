import { BulkEmailReport } from "@/features/email/bulk/ui/BulkEmailReport";

export default async function BulkEmailReportPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}): Promise<React.ReactNode> {
  const { campaignId } = await params;
  return <BulkEmailReport campaignId={campaignId} />;
}
