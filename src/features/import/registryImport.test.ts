import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import {
  customFieldDefs,
  deals,
  importBatches,
  importRows,
  leads,
  notes,
  organizations,
  persons,
} from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import type { StorageClient } from "@/features/files/storage";
import { ok } from "@/types/result";
import { commitBatch, setMapping, validateBatch } from "./batch";
import type { ImportActor } from "./commit";
import { eligibleFields } from "./eligibleFields";
import { handlePrepareJob } from "./prepareJob";
import {
  buildColumnMapping,
  type ImportTarget,
  initialWizardState,
  wizardReducer,
} from "./wizardState";

type TestDb = Parameters<Parameters<typeof withTestDb>[0]>[0];

const signal = new AbortController().signal;

const CSV = [
  "CNPJ,Razao Social,Nome Fantasia,Rua/Avenida,Numero,CEP,Bairro,Municipio,UF,Data de Abertura,Telefones,E-mail,Capital Social,Data da Consulta,Socios,FUNIL",
  '1234567000199,TINTAS DA SERRA LTDA,CASA DAS CORES,RUA A,10,1310100,CENTRO,SANTA LUZ,SP,2001-02-03,"11-33334444,11-987654321",CONTATO@EXEMPLO.COM.BR,50000.00,2026-01-02 10:11:12,Sócio - MARIA DA SILVA,OUTBOUND - TINTAS',
  "11222333000144,EMPRESA ALFA ME,,RUA B,SN,1310100,CENTRO,SANTA LUZ,SP,2002-02-03,99-999999999,NOME@@EXEMPLO.COM,1.00,2026-01-02 10:11:12,,OUTBOUND - TINTAS",
].join("\n");

function storageWith(csv: string): StorageClient {
  return {
    presignPost: () => Promise.resolve(ok({ url: "", fields: {} })),
    headObject: () => Promise.resolve(ok({ size: csv.length, etag: "e", contentType: "text/csv" })),
    presignGet: () => Promise.resolve(ok("")),
    copyObject: () => Promise.resolve(ok(undefined)),
    deleteObject: () => Promise.resolve(ok(undefined)),
    getObjectBytes: () => Promise.resolve(ok(Buffer.from(csv, "utf8"))),
  };
}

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

async function runImport(db: TestDb, actor: ImportActor, target: ImportTarget, csv = CSV) {
  const [batch] = await db
    .insert(importBatches)
    .values({
      targetEntity: target,
      filename: "cnpj.csv",
      status: "uploaded",
      s3Key: "import/x/y.csv",
      createdBy: actor.id,
    })
    .returning();
  if (batch === undefined) throw new Error("batch seed failed");
  await handlePrepareJob(
    db,
    { storage: storageWith(csv) },
    { data: { batchId: batch.id } },
    signal,
  );
  const [prepared] = await db.select().from(importBatches).where(eq(importBatches.id, batch.id));
  const state = wizardReducer(initialWizardState({ target }), {
    type: "prepared",
    headers: prepared?.headers ?? [],
    totalRows: prepared?.totalRows ?? 0,
    previewRows: prepared?.previewRows ?? [],
    suggest: {
      eligible: eligibleFields(target, "csv"),
      defs: (await db.select().from(customFieldDefs)).filter((d) => d.targetEntity === target),
    },
  });
  await setMapping(db, actor, batch.id, buildColumnMapping(state), signal);
  const validated = await validateBatch(db, actor, batch.id, signal);
  const committed = await commitBatch(db, actor, batch.id, signal);
  const rows = await db.select().from(importRows).where(eq(importRows.batchId, batch.id));
  return { validated, committed, errors: rows.flatMap((r) => r.errors ?? []) };
}

async function fieldValues(db: TestDb, values: unknown) {
  const defs = await db.select().from(customFieldDefs);
  return Object.fromEntries(
    Object.entries(values as Record<string, unknown>).map(([key, value]) => [
      defs.find((d) => d.key === key)?.name ?? key,
      value,
    ]),
  );
}

const RECORD_FIELDS = {
  CNPJ: "01.234.567/0001-99",
  "Razão social": "Tintas da Serra LTDA",
  "Capital social": 50000,
  "Data de abertura": "2001-02-03",
  "Data da consulta": "2026-01-02",
};

async function defNames(db: TestDb) {
  const defs = await db.select().from(customFieldDefs);
  return defs.map((d) => `${d.targetEntity}:${d.name}:${d.type}`).sort();
}

async function dealNamed(db: TestDb, title: string) {
  const [deal] = await db.select().from(deals).where(eq(deals.title, title));
  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, deal?.orgId ?? ""));
  const [person] = await db
    .select()
    .from(persons)
    .where(eq(persons.id, deal?.personId ?? ""));
  return { deal, org, person };
}

it("imports the registry sheet as deals with each field in a single place", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Outra"]);
    const funnel = await seedPipelineWithStages(db, ["Lista fria"], { name: "OUTBOUND - TINTAS" });

    const result = await runImport(db, actor, "deal");

    expect(result.errors).toEqual([]);
    expect(result.committed.ok && result.committed.value.imported).toBe(2);
    const { deal, org, person } = await dealNamed(db, "Casa das Cores");
    expect(deal?.pipelineId).toBe(funnel.pipeline.id);
    expect(org?.address).toMatchObject({
      street: "Rua A, Centro",
      houseNumber: "10",
      city: "Santa Luz",
      region: "SP",
      postal: "01310-100",
    });
    expect(org?.customFields).toEqual({});
    expect(await fieldValues(db, deal?.customFields)).toEqual(RECORD_FIELDS);
    expect(await fieldValues(db, person?.customFields)).toEqual({
      Sócios: "Maria da Silva (Sócio)",
    });
    expect(await defNames(db)).toEqual([
      "deal:CNPJ:text",
      "deal:Capital social:monetary",
      "deal:Data da consulta:date",
      "deal:Data de abertura:date",
      "deal:Razão social:text",
      "person:Sócios:large_text",
    ]);
    expect(person?.name).toBe("Maria da Silva");
    expect(person?.primaryEmail).toBe("contato@exemplo.com.br");
    expect(person?.phones.map((p) => [p.label, p.value])).toEqual(
      expect.arrayContaining([
        ["Work", "(11) 3333-4444"],
        ["Mobile", "(11) 98765-4321"],
      ]),
    );
    const bodies = (await db.select().from(notes)).map((n) => n.body);
    expect(bodies).toEqual(["E-mail informado: nome@@exemplo.com"]);
  });
});

it("imports the registry sheet as leads with the fields on the lead and the partners on the person", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);

    const result = await runImport(db, actor, "lead");

    expect(result.errors).toEqual([]);
    const [lead] = await db.select().from(leads).where(eq(leads.title, "Casa das Cores"));
    expect(await fieldValues(db, lead?.customFields)).toEqual(RECORD_FIELDS);
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, lead?.orgId ?? ""));
    expect(org?.customFields).toEqual({});
    const [person] = await db
      .select()
      .from(persons)
      .where(eq(persons.id, lead?.personId ?? ""));
    expect(await fieldValues(db, person?.customFields)).toEqual({
      Sócios: "Maria da Silva (Sócio)",
    });
  });
});

const PARTNER_HEADER = "CNPJ,Razao Social,Socios,E-mail,FUNIL";

function partnerSheet(...rows: [string, string, string][]) {
  return [
    PARTNER_HEADER,
    ...rows.map(([cnpj, name, partners]) =>
      [cnpj, name, `"${partners}"`, "dono@exemplo.com.br", "OUTBOUND - TINTAS"].join(","),
    ),
  ].join("\n");
}

it("lists every partner on the person and appends those of a second company once", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Lista fria"], { name: "OUTBOUND - TINTAS" });
    const csv = partnerSheet(
      ["11222333000144", "ALFA", "Sócio - MARIA DA SILVA,Sócio - JOAO DOS SANTOS"],
      ["11222333000225", "BETA", "Administrador - MARIA DA SILVA,Sócio - ANA LIMA"],
    );

    const result = await runImport(db, actor, "deal", csv);

    expect(result.errors).toEqual([]);
    const all = await db.select().from(persons);
    expect(all).toHaveLength(1);
    expect(await fieldValues(db, all[0]?.customFields)).toEqual({
      Sócios: "Maria da Silva (Sócio), Joao dos Santos (Sócio), Ana Lima (Sócio)",
    });
    expect(await db.select().from(notes)).toHaveLength(0);
  });
});

it("writes into definitions created by hand with other types, without near duplicates", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Lista fria"], { name: "OUTBOUND - TINTAS" });
    await db.insert(customFieldDefs).values([
      { targetEntity: "deal", type: "numeric", name: "CNPJ", key: "cnpj" },
      { targetEntity: "organization", type: "numeric", name: "CNPJ", key: "cnpj" },
      { targetEntity: "deal", type: "text", name: "Data de Abertura", key: "data_de_abertura" },
      { targetEntity: "organization", type: "text", name: "Razao Social", key: "razao_social" },
    ]);
    const [old] = await db
      .insert(organizations)
      .values({
        name: "Antiga",
        ownerId: user.id,
        visibilityLevel: "all",
        customFields: { cnpj: 9888777000166 },
      })
      .returning();

    const result = await runImport(db, actor, "deal");

    expect(result.errors).toEqual([]);
    const { deal, org } = await dealNamed(db, "Casa das Cores");
    expect(await fieldValues(db, deal?.customFields)).toMatchObject({
      CNPJ: "01.234.567/0001-99",
      "Data de Abertura": "03/02/2001",
      "Razão social": "Tintas da Serra LTDA",
    });
    expect(org?.customFields).toEqual({});
    expect(await defNames(db)).toEqual([
      "deal:CNPJ:text",
      "deal:Capital social:monetary",
      "deal:Data da consulta:date",
      "deal:Data de Abertura:text",
      "deal:Razão social:text",
      "organization:CNPJ:numeric",
      "organization:Razao Social:text",
      "person:Sócios:large_text",
    ]);

    await runImport(db, actor, "organization");

    const [kept] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, old?.id ?? ""));
    expect(kept?.customFields).toEqual({ cnpj: "09.888.777/0001-66" });
    const names = await defNames(db);
    expect(names).toContain("organization:CNPJ:text");
    expect(names.filter((n) => n.startsWith("organization:Raz"))).toEqual([
      "organization:Razao Social:text",
    ]);
  });
});

it("keeps a numeric field whose values cannot be turned into a CNPJ without loss", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await db
      .insert(customFieldDefs)
      .values({ targetEntity: "organization", type: "numeric", name: "CNPJ", key: "cnpj" });
    await db.insert(organizations).values({
      name: "Antiga",
      ownerId: user.id,
      visibilityLevel: "all",
      customFields: { cnpj: 12.5 },
    });

    await runImport(db, actor, "organization");

    expect(await defNames(db)).toContain("organization:CNPJ:numeric");
    const bodies = (await db.select().from(notes)).map((n) => n.body);
    expect(bodies.some((b) => b.includes("CNPJ: 01.234.567/0001-99"))).toBe(true);
  });
});

it("imports the registry sheet as organizations without creating the fields twice", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);

    const first = await runImport(db, actor, "organization");
    await runImport(db, actor, "organization");

    expect(first.errors).toEqual([]);
    expect(await db.select().from(customFieldDefs)).toHaveLength(6);
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.name, "Casa das Cores"));
    expect((await fieldValues(db, org?.customFields))["CNPJ"]).toBe("01.234.567/0001-99");
    expect(await db.select().from(persons)).toHaveLength(0);
  });
});

it("keeps the address on the company when the fields already exist", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Lista fria"], { name: "OUTBOUND - TINTAS" });
    await runImport(db, actor, "deal");
    await db.delete(deals);
    await db.delete(organizations);

    const again = await runImport(db, actor, "deal");

    expect(again.errors).toEqual([]);
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.name, "Casa das Cores"));
    expect(org?.address).toMatchObject({ street: "Rua A, Centro" });
    expect(org?.customFields).toEqual({});
  });
});

it("fills only the address of a company that already exists", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await seedPipelineWithStages(db, ["Lista fria"], { name: "OUTBOUND - TINTAS" });
    await db
      .insert(organizations)
      .values({ name: "Casa das Cores", ownerId: user.id, visibilityLevel: "all" });

    await runImport(db, actor, "deal");

    const rows = await db
      .select()
      .from(organizations)
      .where(eq(organizations.name, "Casa das Cores"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.address).toMatchObject({ street: "Rua A, Centro" });
    expect(rows[0]?.customFields).toEqual({});
  });
});

it("writes the registry values as a remark when the field was archived", async () => {
  await withTestDb(async (db) => {
    const user = await seedUser(db);
    const actor = adminActorFor(user.id);
    await db.insert(customFieldDefs).values({
      targetEntity: "organization",
      type: "text",
      name: "CNPJ",
      key: "cnpj",
      archivedAt: new Date(),
    });

    await runImport(db, actor, "organization");

    const bodies = (await db.select().from(notes)).map((n) => n.body);
    expect(bodies.some((b) => b.includes("CNPJ: 01.234.567/0001-99"))).toBe(true);
  });
});
