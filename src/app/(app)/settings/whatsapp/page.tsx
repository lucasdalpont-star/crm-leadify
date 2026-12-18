import { notFound } from "next/navigation";
import { listAssignableUsers } from "@/features/identity/users.service";
import { canManageWhatsApp } from "@/features/whatsapp/access";
import { isWhatsAppEnabled } from "@/features/whatsapp/settings";
import { WA_STRINGS } from "@/features/whatsapp/ui/strings";
import { WhatsAppSettings } from "@/features/whatsapp/ui/WhatsAppSettings";
import { createContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { SettingsHeading } from "../SettingsHeading";
import { SettingsPage } from "../SettingsSurface";

export const metadata = { title: WA_STRINGS.settings.title };

export default async function WhatsAppSettingsPage(): Promise<React.ReactNode> {
  const ctx = await createContext();
  if (ctx.actor === null) notFound();
  if (!canManageWhatsApp(ctx.actor)) return <p>{WA_STRINGS.settings.adminOnly}</p>;
  const heading = (
    <SettingsHeading
      title={WA_STRINGS.settings.title}
      description={WA_STRINGS.settings.description}
    />
  );
  if (!isWhatsAppEnabled())
    return (
      <SettingsPage>
        {heading}
        <p role="status" className="text-sm text-muted-foreground">
          {WA_STRINGS.settings.disabled}
        </p>
      </SettingsPage>
    );
  const signal = new AbortController().signal;
  const [accounts, users] = await Promise.all([
    createCaller(ctx).whatsapp.adminAccounts(),
    listAssignableUsers(ctx.db, signal),
  ]);
  return (
    <SettingsPage>
      {heading}
      <WhatsAppSettings
        selfActorId={ctx.actor.id}
        initialAccounts={accounts}
        users={users.map((u) => ({ id: u.id, name: u.name }))}
      />
    </SettingsPage>
  );
}
