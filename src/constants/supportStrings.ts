export const SUPPORT_STRINGS = {
  untitled: "Conversa de suporte",
  source: "Intercom",
  states: {
    open: "Aberta",
    closed: "Fechada",
    snoozed: "Adiada",
  } as Record<string, string>,
  messageCount: (n: number): string => (n === 1 ? "1 mensagem" : `${n} mensagens`),
  lastReplyBy: (name: string): string => `Última resposta de ${name}`,
  unknownAuthor: "Desconhecido",
  expand: "Mostrar conversa",
  collapse: "Ocultar conversa",
  loading: "Carregando conversa…",
  loadFailed: "Não foi possível carregar esta conversa.",
  retry: "Tentar novamente",
  frameTitle: "conversa de suporte",
} as const;
