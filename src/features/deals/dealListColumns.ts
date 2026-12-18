import type { ColumnDef } from "@/components/data-table/columnModel";

export const DEAL_LIST_COLUMNS: readonly ColumnDef[] = [
  { key: "title", header: "Título", pinned: true, defaultVisible: true },
  { key: "org", header: "Organização", defaultVisible: true },
  { key: "value", header: "Valor", defaultVisible: true },
  { key: "stage", header: "Etapa", defaultVisible: true },
  { key: "owner", header: "Responsável", defaultVisible: true },
  { key: "person", header: "Pessoa de contato", defaultVisible: true },
  { key: "expectedCloseDate", header: "Fechamento previsto", defaultVisible: true },
  { key: "nextActivity", header: "Próxima atividade", defaultVisible: true },
  { key: "status", header: "Status" },
] as const;
