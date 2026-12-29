import type { StageConversionRow, StageSum } from "@/types/stats";

function positionLabel(order: number): string {
  return `Stage ${order + 1}`;
}

function namesByOrder<T extends { order: number; name: string }>(
  perPipeline: readonly T[][],
  hasData: (row: T) => boolean,
): (order: number) => string {
  const used = perPipeline.filter((rows) => rows.some(hasData));
  const source = used.length > 0 ? used : perPipeline;
  return (order) => {
    const names = source.flatMap((rows) =>
      rows.filter((r) => r.order === order).map((r) => r.name),
    );
    return names.length > 0 ? [...new Set(names)].join(" / ") : positionLabel(order);
  };
}

export function aggregateStageConversion(
  perPipeline: readonly StageConversionRow[][],
): StageConversionRow[] {
  const nameAt = namesByOrder(perPipeline, (r) => r.reached > 0);
  const byOrder = new Map<number, { reached: number; dwell: (number | null)[] }>();
  for (const rows of perPipeline) {
    for (const r of rows) {
      const bucket = byOrder.get(r.order) ?? { reached: 0, dwell: [] };
      bucket.reached += r.reached;
      bucket.dwell.push(r.medianDaysInStage);
      byOrder.set(r.order, bucket);
    }
  }

  const orders = [...byOrder.keys()].sort((a, b) => a - b);
  const first = orders[0];
  const base = first === undefined ? 0 : (byOrder.get(first)?.reached ?? 0);

  return orders.map((order) => {
    const bucket = byOrder.get(order);
    const reached = bucket?.reached ?? 0;
    const dwell = bucket?.dwell ?? [];
    return {
      stageId: positionLabel(order),
      name: nameAt(order),
      order,
      reached,
      conversion: base > 0 ? reached / base : 0,
      medianDaysInStage: dwell.length === 1 ? (dwell[0] ?? null) : null,
    };
  });
}

export function aggregateStageSums(perPipeline: readonly StageSum[][]): StageSum[] {
  const nameAt = namesByOrder(perPipeline, (r) => r.dealCount > 0);
  const byOrder = new Map<number, { dealCount: number; total: number }>();
  for (const rows of perPipeline) {
    for (const r of rows) {
      const bucket = byOrder.get(r.order) ?? { dealCount: 0, total: 0 };
      bucket.dealCount += r.dealCount;
      bucket.total += Number(r.total);
      byOrder.set(r.order, bucket);
    }
  }

  return [...byOrder.keys()]
    .sort((a, b) => a - b)
    .map((order) => {
      const bucket = byOrder.get(order);
      return {
        stageId: positionLabel(order),
        name: nameAt(order),
        order,
        dealCount: bucket?.dealCount ?? 0,
        total: (bucket?.total ?? 0).toFixed(2),
      };
    });
}
