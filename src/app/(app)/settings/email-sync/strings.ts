export const EMAIL_SYNC_STRINGS = {
  title: "Sincronização de e-mail",
  intro:
    "Conecte sua caixa de e-mail do Google Workspace para sincronizar e-mails com o CRM Leadify.",
  statusConnected: "Conectada",
  statusDisconnected: "Desconectada",
  statusError: "Precisa de atenção",
  statusStalled: "Sem sincronizar",
  stalledHint:
    "Faz um tempo que não chegam e-mails novos. Reconecte a caixa de e-mail se isso não se resolver sozinho.",
  statusPaused: "Pausada: reconecte esta caixa de e-mail",
  pausedHint:
    "O Google continua recusando que o CRM Leadify leia esta caixa de e-mail, então a sincronização parou. Reconecte para voltar a sincronizar.",
  connectedAs: (email: string) => `Conectada como ${email}`,
  notConnected: "Nenhuma caixa de e-mail conectada ainda.",
  lastSynced: (when: string) => `Última sincronização ${when}`,
  neverSynced: "Ainda não sincronizada",
  lastErrorLabel: "Último erro",
  connect: "Conectar Gmail",
  reconnect: "Reconectar",
  disconnect: "Desconectar",
  connecting: "Conectando...",
  disconnecting: "Desconectando...",
  actionError: "Não foi possível concluir essa ação. Tente novamente.",
  gmailNotConfigured: "O Gmail não está configurado nesta instalação.",
  requiresAuth: "Entre para ver esta página.",
} as const;
