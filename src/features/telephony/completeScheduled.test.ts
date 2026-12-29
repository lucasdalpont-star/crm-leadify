import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { activities, activityTypes, deals, persons } from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { type FinishedCall, writeCallActivity } from "./record";

const signal = () => new AbortController().signal;
const NOW = new Date("2026-03-10T17:00:00Z");
const TODAY_LATE = new Date("2026-03-11T02:30:00Z");
const TOMORROW = new Date("2026-03-11T03:00:00Z");
const YESTERDAY = new Date("2026-03-09T15:00:00Z");
const LAST_WEEK = new Date("2026-03-03T15:00:00Z");

async function world(db: Db) {
  const user = await seedUser(db);
  const other = await seedUser(db);
  const pipe = await seedPipelineWithStages(db, ["Lead"]);
  const [person] = await db
    .insert(persons)
    .values({ name: "Ana", ownerId: user.id, visibilityLevel: "all" })
    .returning();
  const [deal] = await db
    .insert(deals)
    .values({
      title: "Negocio",
      pipelineId: pipe.pipeline.id,
      stageId: pipe.stages[0]?.id ?? "",
      ownerId: user.id,
      personId: person?.id,
      visibilityLevel: "all",
    })
    .returning();
  const types = await db.select().from(activityTypes);
  const typeId = (key: string) => types.find((t) => t.key === key)?.id ?? "";
  const schedule = async (
    subject: string,
    dueAt: Date | null,
    extra: Partial<typeof activities.$inferInsert> = {},
  ) => {
    const [row] = await db
      .insert(activities)
      .values({
        typeId: typeId("call"),
        subject,
        dueAt,
        ownerId: user.id,
        assigneeId: user.id,
        dealId: deal?.id,
        personId: person?.id,
        note: "<p>Falar do orcamento</p>",
        createdAt: LAST_WEEK,
        ...extra,
      })
      .returning();
    return row?.id ?? "";
  };
  const call = (overrides: Partial<FinishedCall> = {}) =>
    db.transaction((tx) =>
      writeCallActivity(
        tx,
        {
          userId: user.id,
          dealId: deal?.id ?? null,
          personId: person?.id ?? null,
          number: "5511987654321",
          direction: "outbound",
          duration: 95,
          hangupCause: "NORMAL_CLEARING",
          recordUrl: "https://rec.example.com/a.mp3",
          startedAt: NOW,
          endedAt: new Date(NOW.getTime() + 95_000),
          ...overrides,
        },
        signal(),
      ),
    );
  const all = () => db.select().from(activities).orderBy(asc(activities.createdAt));
  const byId = async (id: string) =>
    (await db.select().from(activities).where(eq(activities.id, id)))[0];
  const dealRow = async () =>
    (
      await db
        .select()
        .from(deals)
        .where(eq(deals.id, deal?.id ?? ""))
    )[0];
  return { user, other, deal, person, typeId, schedule, call, all, byId, dealRow };
}

describe("ligacao atendida conclui a ligacao agendada", () => {
  it("conclui a mais antiga, sem duplicar, mantendo assunto e anotacao", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      const newer = await w.schedule("Retornar", TODAY_LATE);
      const older = await w.schedule("Primeiro contato", YESTERDAY);

      const id = await w.call();

      expect(id).toBe(older);
      expect(await w.all()).toHaveLength(2);
      const done = await w.byId(older);
      expect(done).toMatchObject({ done: true, subject: "Primeiro contato", dueAt: YESTERDAY });
      expect(done?.doneAt).toEqual(new Date(NOW.getTime() + 95_000));
      expect(done?.note).toContain("<p>Falar do orcamento</p>");
      expect(done?.note).toContain("1 min 35 s");
      expect(done?.note).toContain("Ouvir gravação");
      expect((await w.byId(newer))?.done).toBe(false);
      expect((await w.dealRow())?.nextActivityAt).toEqual(TODAY_LATE);
    });
  });

  it("vale ate o fim do dia em Sao Paulo, sem tocar nas futuras", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      const tomorrow = await w.schedule("Amanha", TOMORROW);
      const undated = await w.schedule("Sem data", null);
      await w.call();
      expect((await w.byId(tomorrow))?.done).toBe(false);
      expect((await w.byId(undated))?.done).toBe(false);
      expect(await w.all()).toHaveLength(3);

      const tonight = await w.schedule("Hoje a noite", TODAY_LATE);
      expect(await w.call()).toBe(tonight);
    });
  });

  it("ligacao nao atendida vira registro e a agendada fica aberta", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      const planned = await w.schedule("Retornar", YESTERDAY);
      const id = await w.call({ duration: 0, hangupCause: "NO_ANSWER" });
      expect(id).not.toBe(planned);
      expect((await w.byId(planned))?.done).toBe(false);
      expect(await w.all()).toHaveLength(2);
    });
  });

  it("ignora de outro usuario, de outro tipo, apagada e de outro negocio", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      await w.schedule("De outro", YESTERDAY, { assigneeId: w.other.id });
      await w.schedule("Tarefa", YESTERDAY, { typeId: w.typeId("task") });
      await w.schedule("Apagada", YESTERDAY, { deletedAt: LAST_WEEK });
      await w.schedule("Sem negocio", YESTERDAY, { dealId: null });
      await w.call();
      const rows = await w.all();
      expect(rows.filter((r) => !r.done)).toHaveLength(4);
      expect(rows).toHaveLength(5);
    });
  });

  it("nao conclui o retorno criado depois que a ligacao comecou", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      const followUp = await w.schedule("Retorno", TODAY_LATE, {
        createdAt: new Date(NOW.getTime() + 60_000),
      });
      await w.call();
      expect((await w.byId(followUp))?.done).toBe(false);
    });
  });

  it("ligacao sem negocio procura pela pessoa", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      const planned = await w.schedule("Retornar", YESTERDAY);
      expect(await w.call({ dealId: null })).toBe(planned);
      expect((await w.dealRow())?.nextActivityAt).toBeNull();
      expect((await w.dealRow())?.lastActivityAt).toEqual(YESTERDAY);
    });
  });
});
