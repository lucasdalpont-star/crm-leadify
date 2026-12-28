import { notFound } from "next/navigation";
import { getAccountStatus } from "@/features/telephony/accounts";
import { TELEPHONY_STRINGS } from "@/features/telephony/strings";
import { TelephonySettings } from "@/features/telephony/TelephonySettings";
import { createContext } from "@/server/trpc/context";
import { SettingsHeading } from "../SettingsHeading";
import { SettingsPage } from "../SettingsSurface";

export const metadata = { title: TELEPHONY_STRINGS.title };

export default async function TelephonySettingsPage(): Promise<React.ReactNode> {
  const ctx = await createContext();
  if (ctx.actor === null) notFound();
  const account = await getAccountStatus(ctx.db, ctx.actor.id, AbortSignal.timeout(8000));
  return (
    <SettingsPage>
      <SettingsHeading
        title={TELEPHONY_STRINGS.title}
        description={TELEPHONY_STRINGS.description}
      />
      <TelephonySettings account={account} />
    </SettingsPage>
  );
}
