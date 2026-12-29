import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { changeLogs, deals } from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { createDeal, moveDeal } from "@/features/deals/dealActions";
import { adminSession, createSession, seedSettings } from "@/features/deals/dealMove.test-helpers";
import type { DashboardFilters } from "@/types/stats";
import { EVERYONE, onlyOwners } from "./ownerIds";
import { stageMovement } from "./stageMovement";

const signal = (): AbortSignal => new AbortController().signal;

const BASE: DashboardFilters = {
  pipelineId: null,
  owners: EVERYONE,
  from: "2026-03-01",
  to: "2026-03-31",
  timeZone: "America/Sao_Paulo",
};

type Db = Parameters<Parameters<typeof withTestDb>[0]>[0];

async function setup(db: Db) {
  await seedSettings(db);
  const u = await seedUser(db);
  const p = await seedPipelineWithStages(db, ["A", "B", "C"]);
  const [a, b, c] = p.stages;
  if (a === undefined || b === undefined || c === undefined) throw new Error("stages");
  const actor = {
    id: u.id,
    type: "admin" as const,
    isActive: true,
    flags: new Set<never>(),
    groupIds: new Set<string>(),
  };

  const oldDeal = async (title: string) => {
    const created = await createDeal(
      db,
      createSession(u.id),
      { title, pipelineId: p.pipeline.id, stageId: a.id },
      signal(),
    );
    if (!created.ok) throw new Error(created.error.message);
    await db
      .update(deals)
      .set({ createdAt: new Date("2026-01-10T12:00:00Z") })
      .where(eq(deals.id, created.value.id));
    return created.value;
  };
  const move = async (deal: { id: string; updatedAt: Date }, toStageId: string) => {
    const [row] = await db.select().from(deals).where(eq(deals.id, deal.id));
    const r = await moveDeal(
      db,
      adminSession(u.id),
      {
        dealId: deal.id,
        toStageId,
        beforePosition: null,
        afterPosition: null,
        expectedUpdatedAt: (row?.updatedAt ?? deal.updatedAt).toISOString(),
      },
      signal(),
    );
    if (!r.ok) throw new Error(r.error.message);
    await db
      .update(changeLogs)
      .set({ createdAt: new Date("2026-03-15T12:00:00Z") })
      .where(eq(changeLogs.entityId, deal.id));
  };
  const entered = async (filters: Partial<DashboardFilters> = {}) => {
    const rows = await stageMovement(db, actor, { ...BASE, ...filters }, [p.pipeline.id], signal());
    return rows.map((r) => [r.name, r.entered]);
  };
  return { u, p, a, b, c, oldDeal, move, entered };
}

describe("stageMovement", () => {
  it("counts deals by when they entered each stage, even if created earlier and lost later", async () => {
    await withTestDb(async (db) => {
      const { b, c, oldDeal, move, entered } = await setup(db);
      const first = await oldDeal("contacted then lost");
      await move(first, b.id);
      await db
        .update(deals)
        .set({ status: "lost", lostTime: new Date("2026-03-16T12:00:00Z") })
        .where(eq(deals.id, first.id));
      const second = await oldDeal("passes through");
      await move(second, b.id);
      await move(second, c.id);
      await move(second, b.id);
      await oldDeal("never moves");

      expect(await entered()).toEqual([
        ["A", 0],
        ["B", 2],
        ["C", 1],
      ]);
    });
  });

  it("counts a deal created in the period as entering its first stage", async () => {
    await withTestDb(async (db) => {
      const { u, p, a, b, move, entered } = await setup(db);
      const created = await createDeal(
        db,
        createSession(u.id),
        { title: "new", pipelineId: p.pipeline.id, stageId: a.id },
        signal(),
      );
      if (!created.ok) throw new Error(created.error.message);
      await db
        .update(deals)
        .set({ createdAt: new Date("2026-03-02T12:00:00Z") })
        .where(eq(deals.id, created.value.id));
      await move(created.value, b.id);

      expect(await entered()).toEqual([
        ["A", 1],
        ["B", 1],
        ["C", 0],
      ]);
    });
  });

  it("respects the period in the viewer's zone and the owner filter", async () => {
    await withTestDb(async (db) => {
      const { b, oldDeal, move, entered } = await setup(db);
      const deal = await oldDeal("late evening");
      await move(deal, b.id);
      await db
        .update(changeLogs)
        .set({ createdAt: new Date("2026-04-01T02:00:00Z") })
        .where(eq(changeLogs.entityId, deal.id));

      expect((await entered())[1]).toEqual(["B", 1]);
      expect((await entered({ timeZone: "UTC" }))[1]).toEqual(["B", 0]);
      expect((await entered({ owners: onlyOwners([]) }))[1]).toEqual(["B", 0]);
    });
  });
});
