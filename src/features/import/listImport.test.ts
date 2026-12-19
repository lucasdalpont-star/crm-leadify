import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { deals, importBatches, importRows, leads, persons } from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import type { MappedRow } from "@/types/import";
import { commitRow, type ImportActor } from "./commit";
import { previewOutcome } from "./previewOutcome";

type TestDb = Parameters<Parameters<typeof withTestDb>[0]>[0];

function adminActorFor(id: string): ImportActor {
  return {
    id,
    type: "admin",
    isActive: true,
    groupIds: new Set<string>(),
    primaryVisibilityGroupId: null,
    flags: new Set(),
  };
}

async function newBatch(
  db: TestDb,
  userId: string,
  target: "deal" | "lead" | "person",
  columnMapping?: Record<string, unknown>,
): Promise<string> {
  const [batch] = await db
    .insert(importBatches)
    .values({
      targetEntity: target,
      filename: "lista.csv",
      createdBy: userId,
      ...(columnMapping === undefined ? {} : { columnMapping }),
    })
    .returning();
  if (batch === undefined) throw new Error("batch seed failed");
  return batch.id;
}

let rowNumber = 0;
async function addRow(db: TestDb, batchId: string, mapped: MappedRow): Promise<string> {
  rowNumber += 1;
  const [row] = await db
    .insert(importRows)
    .values({ batchId, rowNumber, raw: {}, mapped, status: "valid" })
    .returning();
  if (row === undefined) throw new Error("row seed failed");
  return row.id;
}

const signal = new AbortController().signal;

it("sends a deal to the pipeline and stage chosen in the wizard when the sheet has none", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Padrão A"]);
    const chosen = await seedPipelineWithStages(db, ["Lista fria", "Contato feito"]);
    const second = chosen.stages[1];
    if (second === undefined) throw new Error("no stage");
    const batchId = await newBatch(db, user.id, "deal", {
      dedupMode: "skip",
      columns: {},
      options: {
        rowNoteFromUnmapped: false,
        createMissingStages: false,
        defaultPipelineId: chosen.pipeline.id,
        defaultStageId: second.id,
      },
    });
    const rowId = await addRow(db, batchId, { primary: { title: "Clínica Sorriso" } });

    const r = await commitRow(db, actor, rowId, "deal", "skip", signal);
    expect(r.ok && r.value.status).toBe("imported");
    const [deal] = await db.select().from(deals).where(eq(deals.title, "Clínica Sorriso"));
    expect(deal?.pipelineId).toBe(chosen.pipeline.id);
    expect(deal?.stageId).toBe(second.id);
  });
});

it("uses the first stage of the chosen pipeline when no stage is chosen", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Padrão A"]);
    const chosen = await seedPipelineWithStages(db, ["Lista fria", "Contato feito"]);
    const batchId = await newBatch(db, user.id, "deal", {
      dedupMode: "skip",
      columns: {},
      options: {
        rowNoteFromUnmapped: false,
        createMissingStages: false,
        defaultPipelineId: chosen.pipeline.id,
      },
    });
    const rowId = await addRow(db, batchId, { primary: { title: "Sem etapa" } });
    await commitRow(db, actor, rowId, "deal", "skip", signal);
    const [deal] = await db.select().from(deals).where(eq(deals.title, "Sem etapa"));
    expect(deal?.pipelineId).toBe(chosen.pipeline.id);
    expect(deal?.stageId).toBe(chosen.stages[0]?.id);
  });
});

it("lets the sheet's own pipeline and stage win over the wizard's choice", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    const chosen = await seedPipelineWithStages(db, ["Lista fria"]);
    const other = await seedPipelineWithStages(db, ["Entrada", "Proposta"]);
    const proposta = other.stages[1];
    if (proposta === undefined) throw new Error("no stage");
    const batchId = await newBatch(db, user.id, "deal", {
      dedupMode: "skip",
      columns: {},
      options: {
        rowNoteFromUnmapped: false,
        createMissingStages: false,
        defaultPipelineId: chosen.pipeline.id,
        defaultStageId: chosen.stages[0]?.id,
      },
    });
    const rowId = await addRow(db, batchId, {
      primary: { title: "Da planilha", pipeline: other.pipeline.name, stage: proposta.name },
    });
    await commitRow(db, actor, rowId, "deal", "skip", signal);
    const [deal] = await db.select().from(deals).where(eq(deals.title, "Da planilha"));
    expect(deal?.pipelineId).toBe(other.pipeline.id);
    expect(deal?.stageId).toBe(proposta.id);
  });
});

it("does not duplicate deals when the same list is imported again", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Novo"]);
    const mapped = {
      primary: { title: "Clínica Sorriso" },
      organization: { name: "Clínica Sorriso Ltda" },
    };
    const first = await newBatch(db, user.id, "deal");
    const r1 = await commitRow(db, actor, await addRow(db, first, mapped), "deal", "skip", signal);
    expect(r1.ok && r1.value.status).toBe("imported");

    const second = await newBatch(db, user.id, "deal");
    const r2 = await commitRow(db, actor, await addRow(db, second, mapped), "deal", "skip", signal);
    expect(r2.ok && r2.value.status).toBe("skipped_duplicate");

    const sameTitleOtherOrg = {
      primary: { title: "Clínica Sorriso" },
      organization: { name: "Outra Empresa" },
    };
    const r3 = await commitRow(
      db,
      actor,
      await addRow(db, second, sameTitleOtherOrg),
      "deal",
      "skip",
      signal,
    );
    expect(r3.ok && r3.value.status).toBe("imported");
    expect(await db.select().from(deals)).toHaveLength(2);
  });
});

it("does not duplicate leads when the same list is imported again", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    const mapped = { primary: { title: "Lead A" } };
    const first = await newBatch(db, user.id, "lead");
    await commitRow(db, actor, await addRow(db, first, mapped), "lead", "skip", signal);
    const second = await newBatch(db, user.id, "lead");
    const r = await commitRow(db, actor, await addRow(db, second, mapped), "lead", "skip", signal);
    expect(r.ok && r.value.status).toBe("skipped_duplicate");
    expect(await db.select().from(leads)).toHaveLength(1);
  });
});

it("recognises a person without e-mail by phone and name, but not a colleague with the same phone", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    const phone = [{ label: "Mobile", value: "(11) 91234-5678", primary: true }];
    const first = await newBatch(db, user.id, "person");
    const r1 = await commitRow(
      db,
      actor,
      await addRow(db, first, { primary: { name: "Ana Souza", phones: phone, customFields: {} } }),
      "person",
      "skip",
      signal,
    );
    expect(r1.ok && r1.value.status).toBe("imported");

    const second = await newBatch(db, user.id, "person");
    const again = await commitRow(
      db,
      actor,
      await addRow(db, second, {
        primary: { name: "ana souza", phones: [{ ...phone[0], value: "+55 11 91234-5678" }] },
      }),
      "person",
      "skip",
      signal,
    );
    expect(again.ok && again.value.status).toBe("skipped_duplicate");

    const colleague = await commitRow(
      db,
      actor,
      await addRow(db, second, { primary: { name: "Bruno Lima", phones: phone } }),
      "person",
      "skip",
      signal,
    );
    expect(colleague.ok && colleague.value.status).toBe("imported");
    expect(await db.select().from(persons)).toHaveLength(2);
  });
});

it("keeps the imported phone findable by the WhatsApp linking", async () => {
  await withTestDb(async (db) => {
    const { findPersonByPhone } = await import("@/features/whatsapp/linking");
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    const batch = await newBatch(db, user.id, "person");
    await commitRow(
      db,
      actor,
      await addRow(db, batch, {
        primary: {
          name: "Carla Dias",
          phones: [{ label: "Mobile", value: "(31) 99876-5432", primary: true }],
        },
      }),
      "person",
      "skip",
      signal,
    );
    const hit = await findPersonByPhone(db, "5531998765432", signal);
    expect(hit?.name).toBe("Carla Dias");
  });
});

it("predicts how many rows will be created, updated or ignored", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Novo"]);
    const done = await newBatch(db, user.id, "deal");
    await commitRow(
      db,
      actor,
      await addRow(db, done, { primary: { title: "Já existe" } }),
      "deal",
      "skip",
      signal,
    );

    const batch = await newBatch(db, user.id, "deal");
    await addRow(db, batch, { primary: { title: "Já existe" } });
    await addRow(db, batch, { primary: { title: "Novo 1" } });
    await addRow(db, batch, { primary: { title: "Novo 2" } });
    await addRow(db, batch, { primary: { title: "novo 2" } });

    const result = await previewOutcome(db, actor, batch, signal);
    expect(result.ok && result.value).toEqual({ create: 2, update: 0, skip: 2, conflict: 0 });
  });
});
