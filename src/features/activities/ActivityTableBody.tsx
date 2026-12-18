import type React from "react";
import type { RenderWindow } from "@/components/data-table/useRenderWindow";
import { TableRowsSkeleton } from "@/components/shell/skeletons";
import { ActivityDayGroups } from "./ActivityDayGroups";
import type { ActivityTableRow } from "./activityRows";

interface Props {
  loadFailed: boolean;
  loadPending: boolean;
  rowWindow: RenderWindow<ActivityTableRow>;
  groupByDay: boolean;
  renderRow: (row: ActivityTableRow) => React.ReactNode;
  columnCount: number;
  onRetry: () => void;
}

export function ActivityTableBody({
  loadFailed,
  loadPending,
  rowWindow,
  groupByDay,
  renderRow,
  columnCount,
  onRetry,
}: Props): React.ReactNode {
  if (loadFailed) {
    return (
      <tr>
        <td
          colSpan={columnCount}
          role="alert"
          className="px-3 py-10 text-center text-muted-foreground"
        >
          Não foi possível carregar as atividades.{" "}
          <button
            type="button"
            onClick={onRetry}
            className="font-medium text-primary underline underline-offset-2 hover:opacity-90"
          >
            Tentar novamente
          </button>
        </td>
      </tr>
    );
  }
  if (loadPending) {
    return <TableRowsSkeleton columnCount={columnCount} label="Carregando atividades" />;
  }
  if (rowWindow.visible.length === 0) {
    return (
      <tr>
        <td colSpan={columnCount} className="px-3 py-10 text-center text-muted-foreground">
          Nenhuma atividade nesta visualização.
        </td>
      </tr>
    );
  }
  return (
    <>
      {groupByDay ? (
        <ActivityDayGroups
          rows={rowWindow.visible}
          columnCount={columnCount}
          renderRow={renderRow}
        />
      ) : (
        rowWindow.visible.map(renderRow)
      )}
      {rowWindow.hasMore ? (
        <tr>
          <td colSpan={columnCount} className="px-3 py-3 text-center">
            <button
              type="button"
              onClick={rowWindow.showMore}
              className="rounded-md border px-4 py-1.5 text-sm transition-transform hover:bg-accent active:scale-[0.96]"
            >
              Mostrar mais ({rowWindow.remaining} restantes)
            </button>
          </td>
        </tr>
      ) : null}
    </>
  );
}
