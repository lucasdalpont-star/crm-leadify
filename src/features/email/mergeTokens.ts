export interface MergeTokenField {
  label: string;
  token: string;
}

export const MERGE_TOKEN_FIELDS: readonly MergeTokenField[] = [
  { label: "Primeiro nome", token: "person.first_name" },
  { label: "Sobrenome", token: "person.last_name" },
  { label: "Nome completo", token: "person.name" },
  { label: "E-mail do contato", token: "person.email" },
  { label: "Título do negócio", token: "deal.title" },
  { label: "Valor do negócio", token: "deal.value" },
  { label: "Nome da organização", token: "org.name" },
];

export function mergeTokenPlaceholder(token: string): string {
  return `{{${token}}}`;
}
