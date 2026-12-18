export const DEAL_BLOCKS = [
  { id: "summary", name: "Resumo" },
  { id: "details", name: "Detalhes" },
  { id: "person", name: "Pessoa" },
  { id: "organization", name: "Organização" },
  { id: "timeline", name: "Linha do tempo" },
  { id: "email", name: "E-mail" },
] as const;

export type DealBlockId = (typeof DEAL_BLOCKS)[number]["id"];
export const DEAL_BLOCK_IDS = DEAL_BLOCKS.map((b) => b.id);

export function isDealBlockId(v: string): v is DealBlockId {
  return DEAL_BLOCK_IDS.includes(v as DealBlockId);
}
