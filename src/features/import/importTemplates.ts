import type { ImportTarget } from "./wizardState";

export interface TemplateColumn {
  header: string;
  hint: string;
  examples: readonly [string, string, string];
}

export const TEMPLATE_SEPARATOR = ";";
const BOM = "﻿";

const EXAMPLE_PREFIX = "[EXEMPLO]";

const NOTES: TemplateColumn = {
  header: "Observações",
  hint: "Qualquer anotação. Vira uma nota no registro.",
  examples: ["Indicado pelo Marcos", "Atende só à tarde", ""],
};

const WHATSAPP: TemplateColumn = {
  header: "WhatsApp",
  hint: "Celular com DDD. É com ele que a Caixa de entrada reconhece a conversa.",
  examples: ["(11) 90000-0001", "(21) 90000-0002", "(31) 90000-0003"],
};

const PHONE: TemplateColumn = {
  header: "Telefone",
  hint: "Telefone fixo ou comercial, com DDD.",
  examples: ["(11) 3000-0001", "", "(31) 3000-0003"],
};

const EMAIL: TemplateColumn = {
  header: "E-mail",
  hint: "Se o e-mail já existir no CRM, a pessoa não é duplicada.",
  examples: ["ana@exemplo.com.br", "bruno@exemplo.com.br", "carla@exemplo.com.br"],
};

const ORGANIZATION: TemplateColumn = {
  header: "Organização",
  hint: "Nome da empresa. Se já existir no CRM, é reaproveitada.",
  examples: [
    `${EXAMPLE_PREFIX} Clínica Sorriso`,
    `${EXAMPLE_PREFIX} Studio Bela Forma`,
    `${EXAMPLE_PREFIX} Odonto Prime`,
  ],
};

const PERSON: TemplateColumn = {
  header: "Pessoa",
  hint: "Nome do contato na empresa.",
  examples: [`${EXAMPLE_PREFIX} Ana Souza`, `${EXAMPLE_PREFIX} Bruno Lima`, ""],
};

const VALUE: TemplateColumn = {
  header: "Valor",
  hint: "Só o número, por exemplo 1500 ou 1500,50.",
  examples: ["1500", "3000,50", ""],
};

const SOURCE: TemplateColumn = {
  header: "Origem",
  hint: "Como chegou até você: Outbound, Inbound, Indicação, Evento, Anúncio ou Outro.",
  examples: ["Outbound", "Outbound", "Indicação"],
};

const CITY: TemplateColumn = {
  header: "Cidade",
  hint: "Cidade da empresa.",
  examples: ["São Paulo", "Rio de Janeiro", "Belo Horizonte"],
};

const SITE: TemplateColumn = {
  header: "Site",
  hint: "Site da empresa.",
  examples: ["clinicasorriso.exemplo.com.br", "bela-forma.exemplo.com.br", ""],
};

function titled(header: string, hint: string, label: string): TemplateColumn {
  return {
    header,
    hint,
    examples: [
      `${EXAMPLE_PREFIX} ${label} 1`,
      `${EXAMPLE_PREFIX} ${label} 2`,
      `${EXAMPLE_PREFIX} ${label} 3`,
    ],
  };
}

const DEAL_COLUMNS: readonly TemplateColumn[] = [
  titled("Título", "Obrigatório. Nome do negócio, como vai aparecer no funil.", "Proposta"),
  ORGANIZATION,
  PERSON,
  PHONE,
  WHATSAPP,
  EMAIL,
  VALUE,
  {
    header: "Funil",
    hint: "Opcional. Nome de um funil que já existe. Vazio: usa o funil escolhido no passo seguinte.",
    examples: ["", "", ""],
  },
  {
    header: "Etapa",
    hint: "Opcional. Nome de uma etapa que já existe nesse funil. Vazio: usa a etapa escolhida.",
    examples: ["", "", ""],
  },
  SOURCE,
  NOTES,
];

const LEAD_COLUMNS: readonly TemplateColumn[] = [
  titled("Título", "Obrigatório. Nome do lead.", "Lead"),
  ORGANIZATION,
  PERSON,
  PHONE,
  WHATSAPP,
  EMAIL,
  VALUE,
  SOURCE,
  NOTES,
];

const PERSON_COLUMNS: readonly TemplateColumn[] = [
  {
    header: "Nome",
    hint: "Obrigatório. Nome da pessoa.",
    examples: [
      `${EXAMPLE_PREFIX} Ana Souza`,
      `${EXAMPLE_PREFIX} Bruno Lima`,
      `${EXAMPLE_PREFIX} Carla Dias`,
    ],
  },
  ORGANIZATION,
  PHONE,
  WHATSAPP,
  EMAIL,
  NOTES,
];

const ORGANIZATION_COLUMNS: readonly TemplateColumn[] = [
  {
    header: "Nome",
    hint: "Obrigatório. Nome da empresa.",
    examples: ORGANIZATION.examples,
  },
  SITE,
  {
    header: "Setor",
    hint: "Ramo de atuação.",
    examples: ["Odontologia", "Estética", "Odontologia"],
  },
  CITY,
  {
    header: "Estado",
    hint: "Estado ou UF.",
    examples: ["SP", "RJ", "MG"],
  },
  {
    header: "LinkedIn",
    hint: "Endereço do perfil da empresa no LinkedIn.",
    examples: ["", "", ""],
  },
  NOTES,
];

const COLUMNS: Partial<Record<ImportTarget, readonly TemplateColumn[]>> = {
  deal: DEAL_COLUMNS,
  lead: LEAD_COLUMNS,
  person: PERSON_COLUMNS,
  organization: ORGANIZATION_COLUMNS,
};

const FILENAMES: Partial<Record<ImportTarget, string>> = {
  deal: "modelo-negocios.csv",
  lead: "modelo-leads.csv",
  person: "modelo-pessoas.csv",
  organization: "modelo-organizacoes.csv",
};

export function hasTemplate(target: ImportTarget): boolean {
  return COLUMNS[target] !== undefined;
}

export function templateColumns(target: ImportTarget): readonly TemplateColumn[] {
  return COLUMNS[target] ?? [];
}

export function templateFilename(target: ImportTarget): string {
  return FILENAMES[target] ?? "modelo.csv";
}

function escapeCell(value: string): string {
  return /[";\n\r,]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function templateCsv(target: ImportTarget): string {
  const columns = templateColumns(target);
  const lines = [columns.map((c) => escapeCell(c.header))];
  for (const row of [0, 1, 2] as const) {
    lines.push(columns.map((c) => escapeCell(c.examples[row])));
  }
  return `${BOM}${lines.map((cells) => cells.join(TEMPLATE_SEPARATOR)).join("\r\n")}\r\n`;
}
