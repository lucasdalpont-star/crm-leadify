import type { ColumnDef } from "@/components/data-table/columnModel";
import type { LeadSortField } from "../schemas";

export interface LeadColumn extends ColumnDef {
  sortField?: LeadSortField;
}

export const LEAD_COLUMNS: readonly LeadColumn[] = [
  { key: "title", header: "Título", sortField: "title", pinned: true, defaultVisible: true },
  {
    key: "nextActivity",
    header: "Próxima atividade",
    sortField: "nextActivityAt",
    defaultVisible: true,
  },
  { key: "labels", header: "Etiquetas", sortField: "label", defaultVisible: true },
  { key: "sourceOrigin", header: "Origem", sortField: "sourceOrigin", defaultVisible: true },
  { key: "value", header: "Valor", sortField: "value", defaultVisible: false },
  { key: "createdAt", header: "Lead criado em", sortField: "createdAt", defaultVisible: true },
  { key: "owner", header: "Responsável", sortField: "ownerName", defaultVisible: true },
] as const;
