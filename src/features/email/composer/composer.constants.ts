export const ATTACH_MAX_FILE_BYTES = 26_214_400;

export const COMPOSER_STRINGS = {
  addAsActivityLabel: "Adicionar como atividade",
  addAsActivityTooltip: "A atividade será registrada neste negócio quando o e-mail for enviado",
  visibilityLabel: "Visível para todos",
  visibilityPrivateLabel: "Privado, só para você",
  visibilityPickerLabel: "Visibilidade do e-mail",
  defaultActivitySubject: "E-mail enviado",
  emailActivityTypeKey: "email",
  scheduledPastMessage: "Escolha um horário no futuro",
  sendUnconfirmed:
    "Não foi possível confirmar o envio. Confira a conversa antes de tentar de novo.",
  tooManyAgenticRecipients:
    "Esta caixa de e-mail pode enviar para no máximo 50 destinatários por mensagem.",
  headerSettingsLabel: "Configurações de e-mail",
  headerCloseLabel: "Fechar",
  signaturePickerLabel: "Assinatura",
  signatureNoneLabel: "Nenhuma",
  signatureTitle: (name: string): string => `Assinatura: ${name}`,
} as const;
