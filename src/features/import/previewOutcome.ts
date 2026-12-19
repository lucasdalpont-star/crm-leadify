import { and, eq } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { importRows } from "@/db/schema";
import { type MappedRow, upgradeMappedRow } from "@/types/import";
import { ok, type Result } from "@/types/result";
import { loadOwnedBatch, narrowSource, narrowTarget } from "./batchHelpers";
import type { ImportActor } from "./commit";
import { findCandidates, findDuplicateRecord, recordKeyOf } from "./dedup";
import { columnMappingSchema } from "./schemas";
import type { ImportTarget } from "./wizardState";

export interface OutcomePreview {
  create: number;
  update: number;
  skip: number;
  conflict: number;
}

type Outcome = keyof OutcomePreview;

function lowerText(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function fileKeyOf(target: ImportTarget, mapped: MappedRow): string | null {
  const { primary } = mapped;
  if (target === "organization") return lowerText(primary.name) || null;
  if (target === "person") {
    const emails = primary.emails as { value: string }[] | undefined;
    return lowerText(emails?.[0]?.value) || null;
  }
  const title = lowerText(primary.title);
  return title === "" ? null : `${title}|${lowerText(mapped.organization?.name)}`;
}

async function outcomeInDatabase(
  db: Db,
  actor: ImportActor,
  target: ImportTarget,
  mapped: MappedRow,
  dedupMode: "skip" | "update",
  signal: AbortSignal,
): Promise<Outcome> {
  if (target === "person" || target === "organization") {
    const found = await findCandidates(db, actor, target, mapped.primary, signal);
    if (found.outcome === "ambiguous") return "conflict";
    if (found.outcome === "none") return "create";
    return dedupMode === "update" ? "update" : "skip";
  }
  if (target === "deal" || target === "lead") {
    const key = recordKeyOf(mapped);
    if (key === null) return "create";
    return (await findDuplicateRecord(db, actor, target, key, signal)) === null ? "create" : "skip";
  }
  return "create";
}

interface ClassifyContext {
  db: Db;
  actor: ImportActor;
  target: ImportTarget;
  mapped: MappedRow;
  dedupMode: "skip" | "update";
  dedupable: boolean;
  signal: AbortSignal;
}

async function classify(
  ctx: ClassifyContext,
  key: string | null,
  seen: ReadonlySet<string>,
): Promise<Outcome> {
  const { db, actor, target, mapped, dedupMode, signal } = ctx;
  if (!ctx.dedupable) return "create";
  if (key !== null && seen.has(key)) {
    const updates = dedupMode === "update" && (target === "person" || target === "organization");
    return updates ? "update" : "skip";
  }
  return outcomeInDatabase(db, actor, target, mapped, dedupMode, signal);
}

export async function previewOutcome(
  db: Db,
  actor: ImportActor,
  batchId: string,
  signal: AbortSignal,
): Promise<Result<OutcomePreview, AppError>> {
  const owned = await loadOwnedBatch(db, actor, batchId, signal);
  if (owned.ok === false) return owned;
  const target = narrowTarget(owned.value.targetEntity);
  const csv = narrowSource(owned.value.source) === "csv";
  const mapping = columnMappingSchema.safeParse(owned.value.columnMapping);
  const dedupMode = mapping.success ? mapping.data.dedupMode : "skip";
  const rows = await db
    .select({ mapped: importRows.mapped })
    .from(importRows)
    .where(and(eq(importRows.batchId, batchId), eq(importRows.status, "valid")))
    .orderBy(importRows.rowNumber);

  const counts: OutcomePreview = { create: 0, update: 0, skip: 0, conflict: 0 };
  const seen = new Set<string>();
  const dedupable = csv || target === "person" || target === "organization";
  for (const row of rows) {
    signal.throwIfAborted();
    const mapped = upgradeMappedRow(row.mapped);
    const key = dedupable ? fileKeyOf(target, mapped) : null;
    const outcome = await classify(
      { db, actor, target, mapped, dedupMode, dedupable, signal },
      key,
      seen,
    );
    if (key !== null) seen.add(key);
    counts[outcome] += 1;
  }
  return ok(counts);
}
