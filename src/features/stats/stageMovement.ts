import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { dealVisibilityClause } from "@/features/deals/visibility";
import type { PermSetUser } from "@/features/permissions/effective";
import { buildUuidArray } from "@/features/permissions/sql";
import { ownerFilterClause } from "@/features/stats/ownerIds";
import { withinLocalDays } from "@/lib/localDayRange";
import type { DashboardFilters, StageMovementRow } from "@/types/stats";

function toSession(actor: PermSetUser) {
  return {
    userId: actor.id,
    isAdmin: actor.type === "admin",
    isActive: actor.isActive,
    sessionLive: true,
    visibilityGroupIds: Array.from(actor.groupIds),
    managedUserIds: Array.from(actor.managedUserIds ?? []),
  };
}

export async function stageMovement(
  db: Db,
  actor: PermSetUser,
  filters: DashboardFilters,
  pipelineIds: string[],
  signal: AbortSignal,
): Promise<StageMovementRow[]> {
  signal.throwIfAborted();
  if (pipelineIds.length === 0) return [];

  const visClause = dealVisibilityClause(toSession(actor));
  const ownerClause = ownerFilterClause(sql`d.owner_id`, filters.owners);
  const inPeriod = (column: ReturnType<typeof sql>) =>
    withinLocalDays(column, filters.from, filters.to, filters.timeZone);

  const result = await db.execute(sql`
    WITH scoped AS (
      SELECT d.id, d.stage_id, d.created_at
      FROM deals d
      JOIN pipelines p ON p.id = d.pipeline_id
      WHERE d.deleted_at IS NULL
        AND d.archived_at IS NULL
        AND p.is_archived = false
        ${ownerClause}
        AND ${visClause}
    ),
    entries AS (
      SELECT v.id AS deal_id, (cl.new_value #>> '{}')::uuid AS stage_id
      FROM change_logs cl
      JOIN scoped v ON v.id = cl.entity_id
      WHERE cl.entity_type = 'deal' AND cl.field = 'stageId' AND ${inPeriod(sql`cl.created_at`)}
      UNION
      SELECT v.id,
             coalesce((
               SELECT (first.old_value #>> '{}')::uuid
               FROM change_logs first
               WHERE first.entity_type = 'deal' AND first.entity_id = v.id
                 AND first.field = 'stageId'
               ORDER BY first.created_at
               LIMIT 1
             ), v.stage_id)
      FROM scoped v
      WHERE ${inPeriod(sql`v.created_at`)}
    )
    SELECT s.id AS "stageId",
           s.name AS "name",
           p.id AS "pipelineId",
           p.name AS "pipelineName",
           count(e.deal_id)::int AS "entered"
    FROM stages s
    JOIN pipelines p ON p.id = s.pipeline_id
    LEFT JOIN entries e ON e.stage_id = s.id
    WHERE s.pipeline_id = ANY(${buildUuidArray(pipelineIds)})
    GROUP BY s.id, p.id
    ORDER BY p."order", p.id, s."order"
  `);
  signal.throwIfAborted();
  return (result as unknown as { rows: StageMovementRow[] }).rows;
}
