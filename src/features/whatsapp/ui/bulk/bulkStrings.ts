import type {
  WhatsAppBulkCampaignStatus,
  WhatsAppBulkRecipientStatus,
} from "@/constants/whatsappBulk";

export const BULK_PATH = "/inbox/whatsapp/envio-em-massa";
export const BULK_NEW_PATH = `${BULK_PATH}/nova`;
export const bulkCampaignHref = (id: string): string => `${BULK_PATH}/${id}`;

export const CAMPAIGN_STATUS_LABELS: Record<WhatsAppBulkCampaignStatus, string> = {
  draft: "Rascunho",
  sending: "Enviando",
  paused: "Pausada",
  completed: "Concluída",
  canceled: "Cancelada",
};

export const RECIPIENT_STATUS_LABELS: Record<WhatsAppBulkRecipientStatus, string> = {
  pending: "Pendente",
  sent: "Enviado",
  failed: "Falhou",
  skipped: "Ignorado",
};

export const BULK_STRINGS = {
  link: "Envio em massa",
  title: "Envio em massa",
  back: "Voltar para as campanhas",
  newCampaign: "Nova campanha",
  empty: "Nenhuma campanha ainda. Crie a primeira subindo uma planilha.",
  loadFailed: "Não foi possível carregar as campanhas.",
  loading: "Carregando...",
  warningTitle: "Use com responsabilidade",
  warning:
    "Envie apenas para contatos que autorizaram receber suas mensagens. O WhatsApp pode banir números que enviam muitas mensagens ou que são denunciados. Aqueça o número (converse normalmente por alguns dias) antes de enviar em volume alto. Quem responder SAIR ou PARAR nunca mais entra em campanhas.",
  account: "Número de WhatsApp",
  accountPlaceholder: "Escolha o número",
  noConnected: "Nenhum número conectado disponível.",
  name: "Nome da campanha",
  namePlaceholder: "Ex.: Reativação de dezembro",
  sheet: "Planilha",
  sheetHelp:
    "Aceitamos apenas arquivos CSV (.csv). Para usar uma planilha do Excel, abra e escolha Salvar como > CSV. O formato .xlsx ainda não é aceito.",
  columnsTitle: "Como montar a planilha",
  columnsHelp:
    "A coluna telefone é obrigatória (com ou sem 55, aceita máscara como (11) 99999-8888). A coluna nome é opcional. Qualquer outra coluna vira uma variável que você usa na mensagem, por exemplo {{cidade}}.",
  downloadTemplate: "Baixar modelo de planilha",
  chooseFile: "Escolher arquivo CSV",
  fileRead: (name: string, rows: number): string => `${name}: ${rows} linhas lidas`,
  fileEmpty: "Não encontramos linhas nesta planilha.",
  message: "Mensagem",
  messagePlaceholder: "Olá {{nome}}, tudo bem?",
  variables: "Variáveis disponíveis (clique para inserir)",
  firstNameVariable: "primeiro_nome",
  settings: "Proteção do número",
  intervalMin: "Intervalo mínimo (segundos)",
  intervalMax: "Intervalo máximo (segundos)",
  dailyLimit: "Limite diário de mensagens",
  windowStart: "Começar a enviar às (hora)",
  windowEnd: "Parar de enviar às (hora)",
  settingsHelp:
    "Horários no fuso de Brasília. Fora da janela ou ao atingir o limite, a campanha espera e retoma sozinha.",
  preview: "Ver prévia",
  previewing: "Conferindo...",
  previewTitle: "Prévia",
  totalRows: (n: number): string => `${n} linhas na planilha`,
  validCount: (n: number): string => `${n} contatos válidos para envio`,
  optedOut: (n: number): string => `${n} ignorados por terem pedido para sair`,
  invalidCount: (n: number): string => `${n} telefones inválidos removidos`,
  duplicateCount: (n: number): string => `${n} telefones repetidos removidos`,
  sampleTitle: "Primeiras mensagens",
  issuesTitle: "Linhas removidas",
  line: (n: number): string => `Linha ${n}`,
  create: "Criar campanha",
  creating: "Criando...",
  previewFailed: "Não foi possível conferir a planilha.",
  createFailed: "Não foi possível criar a campanha.",
  start: "Iniciar envio",
  pause: "Pausar",
  resume: "Retomar",
  cancel: "Cancelar campanha",
  confirmStart: "Iniciar o envio desta campanha agora?",
  confirmCancel: "Cancelar a campanha? Os pendentes não serão enviados.",
  actionFailed: "Não foi possível concluir a ação.",
  sent: "Enviados",
  failed: "Falhas",
  pending: "Pendentes",
  skipped: "Ignorados",
  progress: "Progresso da campanha",
  nextSend: "Próximo envio",
  openConversations: "Abrir a Caixa de entrada",
  problemsTitle: "Falhas e ignorados",
  noProblems: "Nenhuma falha até agora.",
  limits: (c: { min: number; max: number; daily: number; start: number; end: number }): string =>
    `Intervalo de ${c.min} a ${c.max} s, até ${c.daily} por dia, das ${c.start}h às ${c.end}h`,
  invalidSettings:
    "Confira os números de proteção: o mínimo deve ser menor que o máximo e o horário inicial antes do final.",
  recipientsCount: (n: number): string => `${n} destinatários`,
} as const;
