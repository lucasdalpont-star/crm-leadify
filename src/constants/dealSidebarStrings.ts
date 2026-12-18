export const DEAL_SIDEBAR_STRINGS = {
  sections: {
    summary: "Resumo",
    details: "Detalhes",
    source: "Origem",
    person: "Pessoa",
    participants: "Participantes",
    organization: "Organização",
    overview: "Visão geral",
  },
  menu: {
    editSection: (section: string) => `Editar a seção ${section}`,
    sectionOptions: (section: string) => `Opções de ${section}`,
    fillGaps: "Preencher o que falta",
    switchOrganization: "Trocar por outra organização",
    unlinkOrganization: "Desvincular esta organização",
    switchPerson: "Trocar por outra pessoa",
    unlinkPerson: "Desvincular esta pessoa",
    customizeFields: "Personalizar campos",
    customizeSummary: "Personalizar Resumo",
    manageSections: "Gerenciar seções da barra lateral",
  },
  emptyState: {
    details: "Nenhum campo personalizado ainda. Adicione em Personalizar campos.",
  },
  orgDialog: {
    title: "Trocar organização",
    organization: "Organização",
    save: "Salvar",
    cancel: "Cancelar",
  },
  personDialog: {
    title: "Trocar pessoa",
    person: "Pessoa",
    loadFailed: "Não foi possível carregar as pessoas para vincular.",
    save: "Salvar",
    cancel: "Cancelar",
  },
} as const;
