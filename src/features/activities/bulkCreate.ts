import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { type Activity, deals, leads } from "@/db/schema";
import type { PermSetUser } from "@/features/permissions/effective";
import { assertReferenceVisible } from "@/features/permissions/referenceCheck";
import { guardWrite } from "@/server/guardWrite";
import { err, type Result } from "@/types/result";
import type { DealVisibilitySession } from "@/types/session";
import { createActivity } from "./repo";
import type { bulkCreateActivitiesInput } from "./schemas";

type BulkInput = z.output<typeof bulkCreateActivitiesInput>;

export interface BulkActivityFailure {
  id: string;
  errorId: string;
}

export interface BulkCreateOutcome {
  created: Activity[];
  failures: BulkActivityFailure[];
}

function toSession(actor: PermSetUser): DealVisibilitySession {
  return {
    userId: actor.id,
    isAdmin: actor.type === "admin",
    isActive: actor.isActive,
    sessionLive: true,
    visibilityGroupIds: Array.from(actor.groupIds),
    managedUserIds: Array.from(actor.managedUserIds ?? []),
  };
}

async function loadParent(db: Db, target: BulkInput["target"], id: string) {
  const table = target === "deal" ? deals : leads;
  const [row] = await db
    .select({ ownerId: table.ownerId, personId: table.personId, orgId: table.orgId })
    .from(table)
    .where(and(eq(table.id, id), isNull(table.deletedAt)));
  return row;
}

async function visibleContact(
  db: Db,
  actor: PermSetUser,
  kind: "person" | "organization",
  id: string | null,
  signal: AbortSignal,
): Promise<string | null> {
  if (id === null) return null;
  const visible = await assertReferenceVisible(db, toSession(actor), { kind, id }, signal);
  return visible.ok ? id : null;
}

async function createForRecord(
  db: Db,
  actor: PermSetUser,
  input: BulkInput,
  id: string,
  signal: AbortSignal,
): Promise<Result<Activity, AppError>> {
  const parent = await loadParent(db, input.target, id);
  if (parent === undefined) {
    const missing = input.target === "deal" ? ERROR_IDS.DEAL_NOT_FOUND : ERROR_IDS.LEAD_NOT_FOUND;
    return err(new AppError(missing, "not found", { id }));
  }
  const personId = await visibleContact(db, actor, "person", parent.personId, signal);
  const orgId = await visibleContact(db, actor, "organization", parent.orgId, signal);
  return createActivity(
    db,
    actor,
    {
      ...input.activity,
      dealId: input.target === "deal" ? id : null,
      leadId: input.target === "lead" ? id : null,
      personId,
      orgId,
      assigneeId: input.assigneeId ?? parent.ownerId,
      guestPersonIds: personId === null ? [] : [personId],
    },
    signal,
    { scheduleReminder: false },
  );
}

export async function bulkCreateActivities(
  db: Db,
  actor: PermSetUser,
  input: BulkInput,
  nextSignal: () => AbortSignal,
): Promise<BulkCreateOutcome> {
  const outcome: BulkCreateOutcome = { created: [], failures: [] };
  for (const id of new Set(input.ids)) {
    try {
      const result = await guardWrite("bulkCreateActivities", actor.id, () =>
        createForRecord(db, actor, input, id, nextSignal()),
      );
      if (result.ok) outcome.created.push(result.value);
      else outcome.failures.push({ id, errorId: result.error.id });
    } catch (e) {
      console.error("bulkCreateActivities: record failed", e);
      outcome.failures.push({ id, errorId: ERROR_IDS.DB_WRITE_FAILED });
    }
  }
  return outcome;
}
