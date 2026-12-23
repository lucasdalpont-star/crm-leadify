import { eq } from "drizzle-orm";
import type { PgBoss } from "pg-boss";
import { IMPORT_JOB_TIMEOUT_MS, PGBOSS_QUEUE_IMPORT_PREPARE } from "@/constants/jobNames";
import type { Db } from "@/db/client";
import { db as prodDb } from "@/db/client";
import { importBatches, importRows } from "@/db/schema";
import { makeStorageClient, type StorageClient } from "@/features/files/storage";
import { type ParsedCsv, parseCsv } from "./csvParse";
import { registerBatchWorker } from "./jobRunner";
import { publishImportProgress } from "./progress";
import { fromRegistryExport, isRegistryExport, isRegistryTarget } from "./registryExport";
import { ensureRegistryDefs } from "./registryFields";

const PREVIEW_ROW_COUNT = 20;

interface PrepareJob {
  data: { batchId: string };
}

async function readSheet(
  db: Db,
  batch: { source: string; targetEntity: string },
  text: string,
  signal: AbortSignal,
): Promise<ParsedCsv> {
  const parsed = parseCsv(text);
  const target = batch.targetEntity;
  const registry = batch.source === "csv" && isRegistryExport(parsed.headers);
  if (!registry || !isRegistryTarget(target)) return parsed;
  await ensureRegistryDefs(db, target, signal);
  return fromRegistryExport(parsed, target);
}

export async function handlePrepareJob(
  db: Db,
  deps: { storage: StorageClient },
  job: PrepareJob,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const [batch] = await db
    .select()
    .from(importBatches)
    .where(eq(importBatches.id, job.data.batchId));
  if (batch === undefined || batch.s3Key === null) return;
  if (batch.status !== "uploaded" && batch.status !== "parsing") return;

  await db.update(importBatches).set({ status: "parsing" }).where(eq(importBatches.id, batch.id));
  try {
    const bytes = await deps.storage.getObjectBytes(batch.s3Key, signal);
    if (!bytes.ok) {
      await db
        .update(importBatches)
        .set({ status: "failed" })
        .where(eq(importBatches.id, batch.id));
      return;
    }
    signal.throwIfAborted();

    const { headers, rows } = await readSheet(db, batch, bytes.value.toString("utf8"), signal);
    if (rows.length > 0) {
      await db
        .insert(importRows)
        .values(
          rows.map((raw, i) => ({
            batchId: batch.id,
            rowNumber: i + 1,
            raw,
            status: "pending" as const,
          })),
        )
        .onConflictDoNothing();
    }
    signal.throwIfAborted();

    await db
      .update(importBatches)
      .set({
        status: "mapping_ready",
        headers,
        previewRows: rows.slice(0, PREVIEW_ROW_COUNT),
        totalRows: rows.length,
        processedRows: rows.length,
      })
      .where(eq(importBatches.id, batch.id));

    await publishImportProgress(
      db,
      {
        batchId: batch.id,
        phase: "prepare",
        processed: rows.length,
        total: rows.length,
        status: "mapping_ready",
      },
      signal,
    );
  } catch (e) {
    await db.update(importBatches).set({ status: "failed" }).where(eq(importBatches.id, batch.id));
    throw e;
  }
}

export async function registerImportPrepareWorker(boss: PgBoss): Promise<void> {
  await registerBatchWorker(boss, PGBOSS_QUEUE_IMPORT_PREPARE, (job) =>
    handlePrepareJob(
      prodDb,
      { storage: makeStorageClient() },
      job,
      AbortSignal.timeout(IMPORT_JOB_TIMEOUT_MS),
    ),
  );
}
