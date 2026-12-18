export const X_INBOX_URL = "https://x.com/messages";
export const X_SETTINGS_URL = "/settings/team-mailboxes";

export const X_DM_STRINGS = {
  encryptedMarker: "Criptografada",
  encryptedHeading: "Criptografia de ponta a ponta",
  encryptedBody:
    "Esta conversa tem criptografia de ponta a ponta, então só pode ser lida e respondida no app do X.",
  openInX: "Abrir no X",
  unreadInX: "Não lida no X",
  unread: "Não lida",
  chooseTemplate: "Escolher modelo",
  noTemplates: "Nenhum modelo ainda",
  attachment: "[anexo]",
  rateLimited: (time: string): string =>
    `Esta conta do X atingiu o limite de respostas. Tente novamente depois de ${time}.`,
  rateLimitedNoReset:
    "Esta conta do X atingiu o limite de respostas. Tente novamente em alguns minutos.",
  reconnectRequired:
    "Esta conta do X precisa ser reconectada por um administrador antes de enviar respostas.",
  sendMayHaveSent:
    "Esta resposta pode ter sido enviada. Confira a conversa depois da próxima sincronização antes de enviar de novo.",
  sendFailed: "A resposta não foi enviada.",
  sentNotRecorded:
    "Enviada, mas o CRM Leadify ainda não conseguiu registrar. Ela aparece depois da próxima sincronização.",
  staleBuild:
    "O CRM Leadify foi atualizado enquanto esta página estava aberta. Recarregue a página e envie de novo.",
  unreadable: "Não foi possível ler a mensagem",
  unreadableEncrypted: "Esta mensagem foi criptografada com uma chave anterior e não pode ser lida",
  encryptedUnlockHint:
    "Um administrador pode desbloquear as mensagens criptografadas em Configurações.",
  openSettings: "Abrir Configurações",
  sendUnconfirmed:
    "Não foi possível confirmar o envio. Confira a conversa antes de tentar de novo.",
  errorId: (id: string): string => `ID do erro: ${id}`,
  replyLabel: "Responder",
  replyPlaceholder: "Escreva uma resposta. Cmd ou Ctrl+Enter envia.",
  send: "Enviar",
  sending: "Enviando",
  inbox: "Caixa de entrada",
  archive: "Arquivar",
  unarchive: "Desarquivar",
  markUnread: "Marcar como não lida",
  back: "Voltar",
  loading: "Carregando...",
  loadMore: "Carregar mais",
  loadingMore: "Carregando mais...",
  loadFailed: "Não foi possível carregar as conversas.",
  emptyInbox: "Nenhuma conversa ainda.",
  emptyArchived: "Nenhuma conversa arquivada.",
  unknownParticipant: "Usuário do X",
  xMark: "𝕏",
  messages: "Mensagens",
  conversation: "Conversa",
  keysLocked: "Mensagens criptografadas: bloqueadas",
  keysStale: "Mensagens criptografadas: precisam ser desbloqueadas de novo",
  keysUnlocked: (name: string | null, date: string): string =>
    name === null
      ? `Mensagens criptografadas: desbloqueadas, ${date}`
      : `Mensagens criptografadas: desbloqueadas por ${name}, ${date}`,
  unlock: "Desbloquear",
  unlockAgain: "Desbloquear de novo",
  unlocking: "Desbloqueando",
  removeKeys: "Remover chaves",
  removeKeysTitle: "Remover as chaves das mensagens criptografadas?",
  removeKeysBody:
    "As mensagens criptografadas que chegarem a partir de agora não poderão ser lidas e as respostas serão interrompidas até um administrador desbloquear de novo. As mensagens já exibidas continuam visíveis.",
  unlockTitle: "Desbloquear mensagens criptografadas",
  unlockNote: "Cada senha errada usa uma das tentativas limitadas que o X oferece.",
  passcodeLabel: "Senha",
  cancel: "Cancelar",
  unlockFailed: "Não foi possível desbloquear. Tente novamente.",
  removeKeysFailed: "Não foi possível remover as chaves. Tente novamente.",
  wrongPasscode: (n: number): string =>
    `Senha incorreta. O X permite mais ${n} ${n === 1 ? "tentativa" : "tentativas"}.`,
  wrongPasscodeNoCount: "Senha incorreta.",
  noAttemptsLeft:
    "Acabaram as tentativas. As chaves foram apagadas no X; configure as mensagens criptografadas de novo no app do X.",
} as const;

export const DEAL_X_STRINGS = {
  tab: "X",
  empty: "Ainda não há mensagens do X com este contato.",
  listLoading: "Carregando mensagens do X...",
  listFailed: "Não foi possível carregar as mensagens do X deste negócio.",
  viaAccount: (username: string): string => `via @${username}`,
  messageCount: (n: number): string => `${n} ${n === 1 ? "mensagem" : "mensagens"}`,
  showMessages: "Mostrar mensagens",
  hideMessages: "Ocultar mensagens",
  openInInbox: "Abrir na caixa de entrada",
  loadFailed: "Não foi possível carregar as mensagens.",
  retry: "Tentar novamente",
} as const;
