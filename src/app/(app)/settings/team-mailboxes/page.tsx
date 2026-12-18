import { env } from "@/config/env";
import { ConnectNotice } from "@/features/email/ConnectNotice";
import { TeamMailboxSettings } from "@/features/email/TeamMailboxSettings";
import { listTeamMailboxSettings } from "@/features/email/teamMailboxAdmin";
import { listAssignableUsers } from "@/features/identity/users.service";
import { listXAccountsForAdmin } from "@/features/x-dms/accountAdmin";
import { isXDmsEnabled } from "@/features/x-dms/settings";
import { XAccountsCard } from "@/features/x-dms/ui/XAccountsCard";
import { createContext } from "@/server/trpc/context";
import { SettingsHeading } from "../SettingsHeading";
import { SettingsPage } from "../SettingsSurface";

export const metadata = { title: "Caixas de e-mail da equipe" };

export default async function TeamMailboxesPage({
  searchParams,
}: {
  searchParams: Promise<{ x?: string; connect?: string }>;
}): Promise<React.ReactNode> {
  const { x, connect } = await searchParams;
  const ctx = await createContext();
  if (ctx.actor?.type !== "admin") return <p>É necessário acesso de administrador.</p>;
  const signal = new AbortController().signal;
  const xEnabled = isXDmsEnabled();
  const [mailboxes, users, xAccounts] = await Promise.all([
    listTeamMailboxSettings(ctx.db, ctx.actor.id, signal),
    listAssignableUsers(ctx.db, signal),
    xEnabled ? listXAccountsForAdmin(ctx.db, ctx.actor.id, signal) : Promise.resolve(null),
  ]);
  signal.throwIfAborted();
  if (!mailboxes.ok) return <p role="alert">{mailboxes.error.id}</p>;
  if (xAccounts !== null && !xAccounts.ok) return <p role="alert">{xAccounts.error.id}</p>;
  const assignable = users.map((user) => ({ id: user.id, name: user.name }));
  return (
    <SettingsPage>
      <SettingsHeading
        title="Caixas de e-mail da equipe"
        description="Conecte uma caixa de e-mail do Workspace e escolha quem pode atender as conversas dela."
      />
      {x === "ok" && <p role="status">Conta do X conectada.</p>}
      {x === "error" && (
        <p role="alert">Não foi possível conectar a conta do X. Tente novamente.</p>
      )}
      <ConnectNotice status={connect} />
      <TeamMailboxSettings
        mailboxes={mailboxes.value}
        users={assignable}
        agenticEnabled={env.AGENTIC_INBOX_ENABLED}
        imapEnabled={env.IMAP_ENABLED}
        googleConfigured={env.googleConfigured}
      />
      <XAccountsCard
        enabled={xEnabled}
        accounts={xAccounts?.ok === true ? xAccounts.value : []}
        users={assignable}
      />
    </SettingsPage>
  );
}
