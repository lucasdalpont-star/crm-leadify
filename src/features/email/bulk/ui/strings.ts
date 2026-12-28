import type { EmailBulkCampaignStatus, EmailBulkRecipientStatus } from "@/constants/emailBulk";

export const BULK_EMAIL_PATH = "/inbox/lotes";
export const BULK_EMAIL_NEW_PATH = `${BULK_EMAIL_PATH}/novo`;
export const bulkEmailHref = (id: string): string => `${BULK_EMAIL_PATH}/${id}`;

export const BULK_EMAIL_STATUS_LABELS: Record<EmailBulkCampaignStatus, string> = {
  draft: "Rascunho",
  sending: "Enviando",
  paused: "Pausado",
  completed: "Concluído",
  canceled: "Cancelado",
};

export const BULK_EMAIL_RECIPIENT_LABELS: Record<EmailBulkRecipientStatus, string> = {
  pending: "Pendente",
  sending: "Enviando",
  sent: "Enviado",
  failed: "Falhou",
  skipped: "Ignorado",
};

export const BULK_EMAIL_STRINGS = {
  link: "Envio em lotes",
  title: "E-mails em lotes",
  newBatch: "Novo lote",
  back: "Voltar para os lotes",
  loading: "Carregando...",
  loadFailed: "Não foi possível carregar.",
  empty: "Nenhum lote criado ainda.",
  name: "Nome do lote",
  mailbox: "Caixa remetente",
  noMailbox: "Nenhuma caixa conectada disponível para envio.",
  choose: "Escolha",
  template: "Modelo de e-mail",
  newTemplate: "Criar modelo",
  editTemplate: "Editar modelo",
  templateSaveFailed: "Não foi possível salvar o modelo. Só quem criou o modelo pode editá-lo.",
  templateNameRequired: "Informe um nome antes de salvar.",
  recipients: "Destinatários",
  pipeline: "Funil",
  stage: "Etapa",
  owner: "Dono do negócio",
  allOwners: "Todos",
  filtersHint: "Escolha o modelo, o funil e a etapa para ver os destinatários.",
  selectAll: "Marcar todos",
  clearAll: "Desmarcar todos",
  selected: (n: number, total: number): string => `${n} de ${total} selecionados`,
  noRecipients: "Nenhum contato desta etapa pode receber este modelo.",
  noEmail: (n: number): string => `${n} sem contato ou e-mail disponível`,
  invalid: (n: number): string => `${n} com e-mail inválido`,
  duplicate: (n: number): string => `${n} repetidos`,
  suppressed: (n: number): string => `${n} descadastrados ou com devolução`,
  contacted: (n: number): string => `${n} já contatados ou na fila com este modelo`,
  excludedTitle: "Ficaram de fora",
  preview: "Prévia",
  previewContact: "Ver como fica para",
  previewSubject: "Assunto",
  previewBody: "Corpo do e-mail",
  previewMissing: (names: string): string =>
    `Este contato será ignorado. Variável sem valor: ${names}.`,
  pace: "Ritmo",
  intervalMin: "Intervalo mínimo (minutos)",
  intervalMax: "Intervalo máximo (minutos)",
  dailyLimit: "Limite diário da caixa (máximo 100)",
  windowStart: "Começar às (hora)",
  windowEnd: "Parar às (hora)",
  paceHint:
    "Um e-mail por vez, só de segunda a sexta, no horário de Brasília. O limite soma todos os lotes da mesma caixa; vale o menor entre eles. Feriados não são pulados.",
  create: "Criar lote",
  creating: "Criando...",
  createHint: "O envio só começa quando você clicar em Iniciar na próxima tela.",
  start: "Iniciar envio",
  pause: "Pausar",
  resume: "Retomar",
  cancel: "Cancelar lote",
  confirmStart: "Iniciar o envio deste lote? Os e-mails saem dentro do horário e do limite.",
  confirmCancel: "Cancelar o lote? Os pendentes não serão enviados.",
  actionFailed: "Não foi possível concluir a ação.",
  pending: "Pendentes",
  sent: "Enviados",
  failed: "Falhas",
  skipped: "Ignorados",
  progress: "Progresso do lote",
  nextSend: "Próximo envio a partir de",
  contacts: "Contatos do lote",
  limits: (c: { min: number; max: number; daily: number; start: number; end: number }): string =>
    `Intervalo de ${c.min} a ${c.max} min, até ${c.daily} por dia, das ${c.start}h às ${c.end}h`,
} as const;
