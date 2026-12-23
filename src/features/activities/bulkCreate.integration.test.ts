import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activities, activityGuests, activityTypes, deals, leads, persons } from "@/db/schema";
import type { PermSetUser } from "@/features/permissions/effective";
import type { TestDb } from "@/test/db";

const testDbHolder: { db: TestDb | null } = { db: null };

vi.mock("@/db/client", () => ({
  get db() {
    if (testDbHolder.db === null) throw new Error("testDbHolder.db not initialized");
    return testDbHolder.db.db;
  },
}));
vi.mock("@/features/identity/actions/shared", () => ({
  guardCsrf: vi.fn(() => Promise.resolve({ ok: true })),
}));
const ctxActor: { current: PermSetUser | null } = { current: null };
vi.mock("@/server/trpc/context", () => ({
  createContext: vi.fn(() => Promise.resolve({ actor: ctxActor.current })),
}));
const { notify } = vi.hoisted(() => ({ notify: vi.fn(() => Promise.resolve()) }));
vi.mock("./notifyHelpers", () => ({
  notifyOnActivityCreated: notify,
  notifyOnActivityReassigned: vi.fn(),
  readAssigneeId: vi.fn(),
  activityParentRef: vi.fn(),
}));

import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { makeTestDb } from "@/test/db";
import { bulkCreateActivitiesAction } from "./bulkCreateAction";

function db() {
  if (testDbHolder.db === null) throw new Error("no test db");
  return testDbHolder.db.db;
}

function actor(id: string, type: "admin" | "regular" = "admin"): PermSetUser {
  return { id, type, isActive: true, groupIds: new Set(), flags: new Set() };
}

async function seedScene() {
  const admin = await seedUser(db(), { name: "Admin" });
  const seller = await seedUser(db(), { name: "Seller" });
  const { pipeline, stages } = await seedPipelineWithStages(db(), ["Novo"]);
  const stageId = stages[0]?.id ?? "";
  const [person] = await db()
    .insert(persons)
    .values({ name: "Contato Teste", ownerId: seller.id, visibilityLevel: "all" })
    .returning();
  const base = { pipelineId: pipeline.id, stageId, visibilityLevel: "all" as const };
  const [first, second, archived] = await db()
    .insert(deals)
    .values([
      { ...base, title: "A", boardPosition: "1", ownerId: seller.id, personId: person?.id },
      { ...base, title: "B", boardPosition: "2", ownerId: admin.id },
      { ...base, title: "C", boardPosition: "3", ownerId: seller.id, archivedAt: new Date() },
    ])
    .returning();
  const [type] = await db().select().from(activityTypes).where(eq(activityTypes.key, "call"));
  if (!first || !second || !archived || !person || !type) throw new Error("seed failed");
  const activity = {
    typeId: type.id,
    subject: "Ligar",
    priority: null,
    dueAt: "2030-01-10T12:00:00.000Z",
    allDay: false,
    endAt: null,
    durationMinutes: null,
    location: null,
    note: "<p>Roteiro</p>",
    videoCallUrl: null,
  };
  return { admin, seller, first, second, archived, person, activity };
}

describe("bulkCreateActivitiesAction", () => {
  beforeEach(async () => {
    testDbHolder.db = await makeTestDb();
  });
  afterEach(async () => {
    await testDbHolder.db?.close();
    testDbHolder.db = null;
    ctxActor.current = null;
    vi.clearAllMocks();
  });

  it("creates one activity per deal, linked like the deal page, assigned to each owner", async () => {
    const s = await seedScene();
    ctxActor.current = actor(s.admin.id);
    const r = await bulkCreateActivitiesAction({
      target: "deal",
      ids: [s.first.id, s.second.id, s.first.id, s.archived.id],
      assigneeId: null,
      activity: s.activity,
    });

    expect(r).toEqual({
      ok: true,
      created: 2,
      failures: [{ id: s.archived.id, errorId: "E_DEAL_006" }],
    });
    const rows = await db().select().from(activities);
    expect(rows).toHaveLength(2);
    const byDeal = new Map(rows.map((a) => [a.dealId, a]));
    expect(byDeal.get(s.first.id)).toMatchObject({
      assigneeId: s.seller.id,
      ownerId: s.admin.id,
      personId: s.person.id,
      note: "<p>Roteiro</p>",
    });
    expect(byDeal.get(s.second.id)).toMatchObject({ assigneeId: s.admin.id, personId: null });
    const guests = await db().select().from(activityGuests);
    expect(guests.map((g) => g.personId)).toEqual([s.person.id]);
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("assigns every activity to the picked user and skips deals the actor cannot see", async () => {
    const s = await seedScene();
    await db().update(deals).set({ visibilityLevel: "owner" }).where(eq(deals.id, s.second.id));
    ctxActor.current = {
      ...actor(s.seller.id, "regular"),
      flags: new Set(["activity.create"] as never),
    };
    const r = await bulkCreateActivitiesAction({
      target: "deal",
      ids: [s.first.id, s.second.id],
      assigneeId: s.seller.id,
      activity: s.activity,
    });

    expect(r).toMatchObject({ ok: true, created: 1 });
    expect(r.ok && r.failures.map((f) => f.id)).toEqual([s.second.id]);
    const rows = await db().select().from(activities);
    expect(rows.map((a) => [a.dealId, a.assigneeId])).toEqual([[s.first.id, s.seller.id]]);
  });

  it("links activities to leads", async () => {
    const s = await seedScene();
    ctxActor.current = actor(s.admin.id);
    const [lead] = await db()
      .insert(leads)
      .values({
        title: "Lead",
        ownerId: s.seller.id,
        personId: s.person.id,
        visibilityLevel: "all",
      })
      .returning();
    const r = await bulkCreateActivitiesAction({
      target: "lead",
      ids: [lead?.id ?? ""],
      assigneeId: null,
      activity: s.activity,
    });

    expect(r).toEqual({ ok: true, created: 1, failures: [] });
    const [row] = await db().select().from(activities);
    expect(row).toMatchObject({
      leadId: lead?.id,
      dealId: null,
      personId: s.person.id,
      assigneeId: s.seller.id,
    });
  });

  it("refuses the whole batch without activity.create or with invalid input", async () => {
    const s = await seedScene();
    const input = {
      target: "deal" as const,
      ids: [s.first.id],
      assigneeId: null,
      activity: s.activity,
    };
    ctxActor.current = actor(s.seller.id, "regular");
    expect(await bulkCreateActivitiesAction(input)).toMatchObject({ ok: false });
    ctxActor.current = actor(s.admin.id);
    expect(await bulkCreateActivitiesAction({ ...input, ids: [] })).toEqual({
      ok: false,
      error: { id: "E_ACTIVITY_008" },
    });
    expect(await db().select().from(activities)).toHaveLength(0);
  });
});
