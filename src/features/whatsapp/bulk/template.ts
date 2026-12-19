const VARIABLE_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const ACCENTS = /[̀-ͯ]/g;
const NON_WORD = /[^a-z0-9]+/g;
const EDGE_UNDERSCORES = /^_+|_+$/g;
const FIRST_NAME_KEY = "primeiro_nome";

export function variableKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(ACCENTS, "")
    .toLowerCase()
    .replace(NON_WORD, "_")
    .replace(EDGE_UNDERSCORES, "");
}

export function templateVariables(template: string): string[] {
  const keys = new Set<string>();
  for (const match of template.matchAll(VARIABLE_PATTERN)) keys.add(variableKey(match[1] ?? ""));
  return [...keys].filter((key) => key !== "");
}

export function recipientVariables(
  row: Record<string, string>,
  name: string,
): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const [header, value] of Object.entries(row)) {
    const key = variableKey(header);
    if (key !== "") variables[key] = value.trim();
  }
  const first = name.trim().split(/\s+/)[0] ?? "";
  variables[FIRST_NAME_KEY] = first;
  return variables;
}

export function unknownVariables(template: string, available: readonly string[]): string[] {
  const known = new Set([...available.map(variableKey), FIRST_NAME_KEY]);
  return templateVariables(template).filter((key) => !known.has(key));
}

export function renderTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(VARIABLE_PATTERN, (_all, raw: string) => {
    return variables[variableKey(raw)] ?? "";
  });
}
