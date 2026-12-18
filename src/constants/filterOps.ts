export const FILTER_OP_KEYS = [
  "eq",
  "neq",
  "gt",
  "lt",
  "gte",
  "lte",
  "contains",
  "notContains",
  "startsWith",
  "isEmpty",
  "isNotEmpty",
] as const;
export type FilterOpKey = (typeof FILTER_OP_KEYS)[number];

export const FILTER_OP_LABELS: Record<FilterOpKey, string> = {
  eq: "é",
  neq: "não é",
  contains: "contém",
  notContains: "não contém",
  startsWith: "começa com",
  gt: "maior que",
  lt: "menor que",
  gte: "no mínimo",
  lte: "no máximo",
  isEmpty: "está vazio",
  isNotEmpty: "não está vazio",
};

export const VALUELESS_OPS: ReadonlySet<string> = new Set(["isEmpty", "isNotEmpty"]);

export const TEXT_OPS = [
  "contains",
  "notContains",
  "startsWith",
  "eq",
  "neq",
  "isEmpty",
  "isNotEmpty",
] as const;
export const ORDERED_OPS = [
  "eq",
  "neq",
  "gt",
  "lt",
  "gte",
  "lte",
  "isEmpty",
  "isNotEmpty",
] as const;
export const EXACT_OPS = ["eq", "neq"] as const;
export const ARRAY_OPS = ["eq", "neq", "isEmpty", "isNotEmpty"] as const;
