import { agenticMailboxErrorMessage } from "./agenticConnectMessages";

export function AgenticMailboxNotice({
  disconnected,
  lastErrorId,
  agenticEnabled,
}: {
  disconnected: boolean;
  lastErrorId: string | null;
  agenticEnabled: boolean;
}): React.ReactNode {
  if (disconnected) {
    return (
      <p className="text-sm text-destructive">
        Esta caixa de e-mail está desconectada, então a sincronização e o envio estão parados.
        {agenticEnabled ? " Reconecte com novas credenciais." : ""}
      </p>
    );
  }
  if (lastErrorId === null) return null;
  return <p className="text-sm text-destructive">{agenticMailboxErrorMessage(lastErrorId)}</p>;
}
