export const MARKETING_STRINGS = {
  source: "Campanha do Brevo",
  status: {
    delivered: "Entregue",
    opened: "Aberto",
    clicked: "Clicado",
    softBounce: "Rejeição temporária",
    hardBounce: "Rejeição permanente",
    complaint: "Denúncia de spam",
    unsubscribed: "Cancelou a inscrição",
  },
  clickedLinks: (n: number): string => (n === 1 ? "Link clicado (1)" : `Links clicados (${n})`),
  truncated: (limit: number): string => `Mostrando as últimas ${limit} campanhas`,
} as const;
