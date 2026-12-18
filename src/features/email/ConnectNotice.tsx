import { EMAIL_CONNECT_STATUS, type EmailConnectStatus } from "@/constants/emailConnect";
import { ERROR_IDS } from "@/constants/errorIds";
import { cn } from "@/lib/utils";

const NOTICE_TEXT: Partial<Record<EmailConnectStatus, string>> = {
  [EMAIL_CONNECT_STATUS.error]: "Não foi possível conectar a caixa de e-mail. Tente de novo.",
  [EMAIL_CONNECT_STATUS.syncNotQueued]: `A caixa de e-mail foi conectada, mas a sincronização não pôde ser colocada na fila (${ERROR_IDS.GMAIL_INITIAL_SYNC_NOT_QUEUED}). Se nenhum e-mail chegar, desconecte a caixa e conecte de novo. Os e-mails já salvos são mantidos.`,
  [EMAIL_CONNECT_STATUS.accountMismatch]: `Você entrou com uma conta do Google diferente da desta caixa de e-mail, então nada foi alterado (${ERROR_IDS.GMAIL_TEAM_MAILBOX_RECONNECT_MISMATCH}). Reconecte e entre com o endereço da própria caixa.`,
};

function isKnownStatus(value: unknown): value is EmailConnectStatus {
  return Object.values<unknown>(EMAIL_CONNECT_STATUS).includes(value);
}

export function ConnectNotice({
  status,
  className,
}: {
  status: unknown;
  className?: string;
}): React.ReactNode {
  if (!isKnownStatus(status)) return null;
  const text = NOTICE_TEXT[status];
  if (text === undefined) return null;
  return (
    <p role="alert" className={cn("text-sm text-destructive", className)}>
      {text}
    </p>
  );
}
