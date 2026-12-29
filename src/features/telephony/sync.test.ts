import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { activities, deals, persons, telephonyAccounts, telephonyCalls, users } from "@/db/schema";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import type { PermSetUser } from "@/features/permissions/effective";
import { activitiesPerformance } from "@/features/stats/activitiesPerformance";
import { makeTestDb } from "@/test/db";
import { syncTelephonyCalls } from "./sync";
import { recordHangup } from "./webhook";

let ctx: Awaited<ReturnType<typeof makeTestDb>>;
beforeAll(async () => {
  ctx = await makeTestDb();
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  await ctx.db.delete(telephonyAccounts);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const signal = (): AbortSignal => new AbortController().signal;
const HOUR = 3_600_000;
const ago = (ms: number): Date => new Date(Date.now() - ms);
const apiTime = (at: Date): string => new Date(at.getTime() - 3 * HOUR).toISOString();
const realTime = (raw: string): string => new Date(Date.parse(raw) + 3 * HOUR).toISOString();

async function connect(extension = "1012", connectedAt = ago(48 * HOUR)) {
  const user = await seedUser(ctx.db);
  const { encryptToken } = await import("@/features/email/crypto");
  await ctx.db.insert(telephonyAccounts).values({
    userId: user.id,
    tokenEnc: encryptToken(`token-${user.id}`),
    apiUserId: crypto.randomUUID(),
    apiName: "Karla",
    apiEmail: `${user.id}@x.com`,
    extension,
    integrationId: 1,
    webhookSecret: "s".repeat(32),
    createdAt: connectedAt,
  });
  return user;
}

function outbound(extra: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    call_type: "outbound",
    started_at: apiTime(ago(HOUR)),
    ended_at: apiTime(ago(HOUR - 90_000)),
    from: "1012",
    to: "5511987654321",
    duration: 90,
    hangup_cause: "NORMAL_CLEARING",
    record_url: "https://listener.api4com.com/files/listen/abc.mp3",
    metadata: {},
    ...extra,
  };
}

function fakeCalls(pages: unknown[][], status = 200) {
  const f = vi.fn((url: string, init: RequestInit) => {
    void init;
    const page = Number(new URL(url).searchParams.get("page"));
    const meta = page < pages.length ? { currentPage: page, nextPage: page + 1 } : {};
    return Promise.resolve(
      new Response(JSON.stringify({ data: pages[page - 1] ?? [], meta }), { status }),
    );
  });
  vi.stubGlobal("fetch", f);
  return f;
}

const run = (state = new Map<string, number>()) => syncTelephonyCalls(ctx.db, state, signal());

const activitiesOf = (userId: string) =>
  ctx.db.select().from(activities).where(eq(activities.assigneeId, userId));

async function contact(ownerId: string, phone: string, name = "Ana Souza") {
  const [row] = await ctx.db
    .insert(persons)
    .values({
      name,
      ownerId,
      visibilityLevel: "all",
      phones: [{ label: "work", value: phone, primary: true }],
    })
    .returning();
  return row!;
}

async function openDeal(ownerId: string, personId: string, title = "Negócio") {
  const pipe = await seedPipelineWithStages(ctx.db, ["Lead"]);
  const [row] = await ctx.db
    .insert(deals)
    .values({
      title,
      pipelineId: pipe.pipeline.id,
      stageId: pipe.stages[0]!.id,
      ownerId,
      personId,
      visibilityLevel: "all",
    })
    .returning();
  return { deal: row!, pipelineId: pipe.pipeline.id };
}

async function buttonCall(userId: string, extra: Partial<typeof telephonyCalls.$inferInsert> = {}) {
  const [row] = await ctx.db
    .insert(telephonyCalls)
    .values({
      userId,
      number: "+5511987654321",
      status: "placed",
      createdAt: ago(HOUR),
      ...extra,
    })
    .returning();
  return row!;
}

const hangup = (callRef: string, id: string) => ({
  eventType: "channel-hangup",
  id,
  duration: 90,
  hangupCause: "NORMAL_CLEARING",
  metadata: { gateway: "leadify-crm", callRef },
});

describe("importing calls made or received in the Webphone", () => {
  it("records a dialed call against the only contact and its only open deal", async () => {
    const user = await connect();
    const phone = `(11) 9${Math.floor(Math.random() * 1e8)
      .toString()
      .padStart(8, "0")}`;
    const person = await contact(user.id, phone);
    const { deal } = await openDeal(user.id, person.id);
    const call = outbound({ to: `55${phone.replace(/\D/g, "")}` });
    fakeCalls([[call]]);
    await run();
    const rows = await activitiesOf(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      done: true,
      ownerId: user.id,
      personId: person.id,
      dealId: deal.id,
      durationMinutes: 2,
      subject: "Ligação feita para Ana Souza (Atendida)",
    });
    expect(rows[0]?.doneAt?.toISOString()).toBe(realTime(call.ended_at));
    expect(rows[0]?.dueAt?.toISOString()).toBe(realTime(call.started_at));
    expect(rows[0]?.note).toContain("Feita");
    expect(rows[0]?.note).toContain("1 min 30 s");
    expect(rows[0]?.note).toContain("abc.mp3");
    const [updated] = await ctx.db.select().from(deals).where(eq(deals.id, deal.id));
    expect(updated?.lastActivityAt).not.toBeNull();
  });

  it("matches a number stored without the ninth digit", async () => {
    const user = await connect();
    const person = await contact(user.id, "(31) 8111-2233", "Beto");
    fakeCalls([[outbound({ to: "+5531981112233" })]]);
    await run();
    expect((await activitiesOf(user.id))[0]?.personId).toBe(person.id);
  });

  it("does not guess between two contacts or two open deals", async () => {
    const user = await connect();
    await contact(user.id, "(41) 98888-0001", "Um");
    await contact(user.id, "41988880001", "Dois");
    const single = await contact(user.id, "(41) 98888-0002", "Tres");
    await openDeal(user.id, single.id, "A");
    await openDeal(user.id, single.id, "B");
    fakeCalls([[outbound({ to: "41988880001" }), outbound({ to: "41988880002" })]]);
    await run();
    const rows = await activitiesOf(user.id);
    const unknown = rows.find((r) => r.personId === null);
    expect(unknown?.subject).toBe("Ligação feita para +5541988880001 (Atendida)");
    const known = rows.find((r) => r.personId === single.id);
    expect(known?.dealId).toBeNull();
  });

  it("records a missed incoming call with the caller number", async () => {
    const user = await connect();
    fakeCalls([
      [
        outbound({
          call_type: "inbound",
          from: "5521977776666",
          to: "1012",
          duration: 0,
          hangup_cause: "ORIGINATOR_CANCEL",
        }),
      ],
    ]);
    await run();
    const [row] = await activitiesOf(user.id);
    expect(row?.subject).toBe("Ligação recebida de +5521977776666 (Perdida)");
    expect(row?.note).toContain("Recebida");
    expect(row?.note).not.toContain("abc.mp3");
    expect(row?.done).toBe(true);
  });

  it("ignores other extensions, calls before the connection and calls still going on", async () => {
    const user = await connect("1012", ago(2 * HOUR));
    fakeCalls([
      [
        outbound({ from: "1013" }),
        outbound({ started_at: apiTime(ago(3 * HOUR)) }),
        outbound({ ended_at: null, hangup_cause: null }),
        outbound({ call_type: "inbound", from: "5521977776666", to: "1013" }),
        { garbage: true },
      ],
    ]);
    await run();
    expect(await activitiesOf(user.id)).toHaveLength(0);
  });

  it("is idempotent across runs, restarts and two workers at once", async () => {
    const user = await connect();
    fakeCalls([[outbound()]]);
    await Promise.all([run(), run()]);
    await run();
    expect(await activitiesOf(user.id)).toHaveLength(1);
  });

  it("reads every page and asks only for calls since the connection", async () => {
    const connectedAt = ago(5 * HOUR);
    const user = await connect("1012", connectedAt);
    const f = fakeCalls([[outbound()], [outbound()]]);
    await run();
    expect(await activitiesOf(user.id)).toHaveLength(2);
    const url = new URL(f.mock.calls[0]![0]);
    expect(JSON.parse(url.searchParams.get("filter")!)).toEqual({
      where: { started_at: { gte: apiTime(connectedAt) } },
      order: "started_at DESC",
      limit: 100,
    });
    expect(f.mock.calls[0]![1].headers).toMatchObject({ Authorization: `token-${user.id}` });
  });

  it("does not move the window forward when api4com refuses", async () => {
    const user = await connect();
    const state = new Map<string, number>();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fakeCalls([[]], 429);
    await run(state);
    expect(state.has(user.id)).toBe(false);
    fakeCalls([[outbound()]]);
    await run(state);
    expect(state.has(user.id)).toBe(true);
    expect(await activitiesOf(user.id)).toHaveLength(1);
  });

  it("marks a rejected token and stops asking", async () => {
    const user = await connect();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fakeCalls([[]], 401);
    await run();
    const [account] = await ctx.db
      .select()
      .from(telephonyAccounts)
      .where(eq(telephonyAccounts.userId, user.id));
    expect(account?.tokenInvalidAt).not.toBeNull();
    const f = fakeCalls([[outbound()]]);
    await run();
    expect(f).not.toHaveBeenCalled();
  });

  it("skips deactivated users", async () => {
    const user = await connect();
    await ctx.db.update(users).set({ isActive: false }).where(eq(users.id, user.id));
    const f = fakeCalls([[outbound()]]);
    await run();
    expect(f).not.toHaveBeenCalled();
  });
});

describe("calls started by the Ligar button", () => {
  it("does not duplicate one the webhook already recorded", async () => {
    const user = await connect();
    const call = await buttonCall(user.id, { externalCallId: "ext-1" });
    await recordHangup(ctx.db, user.id, hangup(call.id, "ext-1"), signal());
    fakeCalls([[outbound({ id: "ext-1", metadata: { callRef: call.id } })]]);
    await run();
    expect(await activitiesOf(user.id)).toHaveLength(1);
  });

  it("recovers a lost webhook, and a late webhook adds nothing", async () => {
    const user = await connect();
    const person = await contact(user.id, "(51) 97777-1234", "Carla");
    const call = await buttonCall(user.id, { personId: person.id });
    fakeCalls([[outbound({ id: "ext-2", metadata: { callRef: call.id } })]]);
    await run();
    await recordHangup(ctx.db, user.id, hangup(call.id, "ext-2"), signal());
    const rows = await activitiesOf(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.personId).toBe(person.id);
    const [saved] = await ctx.db
      .select()
      .from(telephonyCalls)
      .where(eq(telephonyCalls.id, call.id));
    expect(saved).toMatchObject({ status: "finished", externalCallId: "ext-2" });
  });

  it("keeps one activity when webhook and import arrive together", async () => {
    const user = await connect();
    const call = await buttonCall(user.id);
    fakeCalls([[outbound({ id: "ext-3", metadata: { callRef: call.id } })]]);
    await Promise.all([run(), recordHangup(ctx.db, user.id, hangup(call.id, "ext-3"), signal())]);
    expect(await activitiesOf(user.id)).toHaveLength(1);
  });

  it("pairs by number and time when the list brings no reference", async () => {
    const user = await connect();
    const call = await buttonCall(user.id, { status: "unconfirmed" });
    fakeCalls([[outbound({ id: "ext-4", metadata: null })]]);
    await run();
    await recordHangup(ctx.db, user.id, hangup(call.id, "ext-4"), signal());
    expect(await activitiesOf(user.id)).toHaveLength(1);
  });

  it("does not let a refused attempt swallow a call dialed by hand right after", async () => {
    const user = await connect();
    await buttonCall(user.id, { status: "failed" });
    fakeCalls([[outbound({ metadata: null })]]);
    await run();
    expect(await activitiesOf(user.id)).toHaveLength(1);
  });
});

describe("Desempenho", () => {
  it("counts an unknown-number call for admins, but not under a pipeline filter", async () => {
    const user = await connect();
    const admin = await seedUser(ctx.db);
    const actor: PermSetUser = {
      id: admin.id,
      type: "admin",
      isActive: true,
      groupIds: new Set(),
      flags: new Set(),
    };
    fakeCalls([[outbound({ to: "5561955554444" })]]);
    await run();
    const filters = {
      pipelineId: null,
      owners: { everyone: false as const, ids: [user.id] },
      from: ago(72 * HOUR)
        .toISOString()
        .slice(0, 10),
      to: ago(-24 * HOUR)
        .toISOString()
        .slice(0, 10),
      timeZone: "UTC",
    };
    expect((await activitiesPerformance(ctx.db, actor, filters, signal())).completed).toBe(1);
    const pipe = await seedPipelineWithStages(ctx.db, ["Lead"]);
    const filtered = { ...filters, pipelineId: pipe.pipeline.id };
    expect((await activitiesPerformance(ctx.db, actor, filtered, signal())).completed).toBe(0);
  });
});
