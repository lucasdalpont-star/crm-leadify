import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ERROR_IDS } from "@/constants/errorIds";
import { activities, deals, persons, telephonyAccounts, telephonyCalls } from "@/db/schema";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import type { PermSetUser } from "@/features/permissions/effective";
import { makeTestDb } from "@/test/db";
import { connectAccount, disconnectAccount, getAccountStatus } from "./accounts";
import { startCall } from "./calls";
import { recordHangup } from "./webhook";

let ctx: Awaited<ReturnType<typeof makeTestDb>>;
beforeAll(async () => {
  ctx = await makeTestDb();
});
afterAll(async () => {
  await ctx.close();
});
afterEach(() => vi.unstubAllGlobals());

const signal = (): AbortSignal => new AbortController().signal;
const PHONE = "(11) 98765-4321";

function actorOf(user: { id: string }): PermSetUser {
  return {
    id: user.id,
    type: "regular",
    isActive: true,
    groupIds: new Set(),
    flags: new Set(["activity.create"]),
  };
}

interface Api {
  uuid?: string;
  callStatus?: number;
}

function fakeApi4com({ uuid = crypto.randomUUID(), callStatus = 200 }: Api = {}) {
  const f = vi.fn((url: string, init: RequestInit) => {
    const json = (body: unknown, status = 200) =>
      Promise.resolve(new Response(JSON.stringify(body), { status }));
    if (url.endsWith("/users/me")) return json({ uuid, name: "Karla", email: "k@x.com" });
    if (url.includes("sippulse"))
      return json([{ id: 1, metadata: { username: "1012", password: "segredo-sip" } }]);
    if (url.endsWith("/calls")) return json({ id: `ext-${crypto.randomUUID()}` }, callStatus);
    if (init.method === "GET") return json([]);
    return json({ id: 55, gateway: "leadify-crm" });
  });
  vi.stubGlobal("fetch", f);
  return f;
}

async function setup(api: Api = {}) {
  const user = await seedUser(ctx.db);
  const actor = actorOf(user);
  const pipe = await seedPipelineWithStages(ctx.db, ["Lead"]);
  const [person] = await ctx.db
    .insert(persons)
    .values({
      name: "Ana <b>Souza</b>",
      ownerId: user.id,
      visibilityLevel: "all",
      phones: [{ label: "work", value: PHONE, primary: true }],
    })
    .returning();
  const [deal] = await ctx.db
    .insert(deals)
    .values({
      title: "Negócio",
      pipelineId: pipe.pipeline.id,
      stageId: pipe.stages[0]!.id,
      ownerId: user.id,
      personId: person!.id,
      visibilityLevel: "all",
    })
    .returning();
  const f = fakeApi4com(api);
  const connected = await connectAccount(ctx.db, user.id, "token-da-karla-123456", signal());
  expect(connected.ok).toBe(true);
  return { user, actor, person: person!, deal: deal!, fetchMock: f };
}

async function callRow(userId: string) {
  const [row] = await ctx.db.select().from(telephonyCalls).where(eq(telephonyCalls.userId, userId));
  return row!;
}

const hangup = (callRef: string, extra: Record<string, unknown> = {}) => ({
  eventType: "channel-hangup",
  id: "ext-hook",
  duration: 269,
  hangupCause: "NORMAL_CLEARING",
  answeredAt: "2026-10-23 14:02:11",
  recordUrl: "https://listener.api4com.com/files/listen/abc.mp3",
  metadata: { gateway: "leadify-crm", callRef, dealId: crypto.randomUUID() },
  ...extra,
});

async function activitiesOf(userId: string) {
  return ctx.db.select().from(activities).where(eq(activities.assigneeId, userId));
}

describe("connecting an account", () => {
  it("stores the token encrypted and never stores the SIP password", async () => {
    const { user } = await setup();
    const raw = await ctx.db.execute(
      sql`SELECT row_to_json(t)::text AS j, encode(token_enc, 'escape') AS tok
          FROM telephony_accounts t WHERE user_id = ${user.id}`,
    );
    const row = raw.rows[0] as { j: string; tok: string };
    expect(row.j).not.toContain("token-da-karla");
    expect(row.tok).not.toContain("token-da-karla");
    expect(row.j).not.toContain("segredo-sip");
  });

  it("gives the browser no token and no webhook secret", async () => {
    const { user } = await setup();
    const status = await getAccountStatus(ctx.db, user.id, signal());
    expect(status).toEqual({
      name: "Karla",
      email: "k@x.com",
      extension: "1012",
      tokenInvalid: false,
    });
  });

  it("registers the webhook under this CRM with a secret in the path", async () => {
    const { user, fetchMock } = await setup();
    const patch = fetchMock.mock.calls.find(([, init]) => init.method === "PATCH");
    const url = JSON.parse(patch?.[1].body as string).metadata.webhookUrl as string;
    const [account] = await ctx.db
      .select()
      .from(telephonyAccounts)
      .where(eq(telephonyAccounts.userId, user.id));
    expect(url.endsWith(`/api/telephony/webhook/${user.id}/${account!.webhookSecret}`)).toBe(true);
    expect(account!.webhookSecret.length).toBeGreaterThanOrEqual(32);
  });

  it("refuses an api4com user already connected by someone else, before touching its webhook", async () => {
    const uuid = crypto.randomUUID();
    await setup({ uuid });
    const other = await seedUser(ctx.db);
    const f = fakeApi4com({ uuid });
    const r = await connectAccount(ctx.db, other.id, "token-repetido-123456", signal());
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.TEL_ACCOUNT_IN_USE);
    expect(f.mock.calls.some(([, init]) => init.method === "PATCH")).toBe(false);
  });

  it("disconnect removes the account and the webhook integration", async () => {
    const { user, fetchMock } = await setup();
    await disconnectAccount(ctx.db, user.id, signal());
    expect(await getAccountStatus(ctx.db, user.id, signal())).toBeNull();
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => init.method === "DELETE" && url.endsWith("/integrations/55"),
      ),
    ).toBe(true);
  });
});

describe("starting a call", () => {
  it("saves who called whom before asking api4com", async () => {
    const { actor, person, deal } = await setup();
    const r = await startCall(
      ctx.db,
      actor,
      { personId: person.id, dealId: deal.id, phone: PHONE },
      signal(),
    );
    expect(r.ok).toBe(true);
    const row = await callRow(actor.id);
    expect(row).toMatchObject({
      personId: person.id,
      dealId: deal.id,
      number: "+5511987654321",
      status: "placed",
    });
  });

  it("does not call through a deal the person cannot see", async () => {
    const { person, deal, fetchMock } = await setup();
    await ctx.db.update(deals).set({ visibilityLevel: "owner" }).where(eq(deals.id, deal.id));
    const stranger = await seedUser(ctx.db);
    fakeApi4com();
    await connectAccount(ctx.db, stranger.id, "token-de-outro-123456", signal());
    fetchMock.mockClear();
    const r = await startCall(
      ctx.db,
      actorOf(stranger),
      { personId: person.id, dealId: deal.id, phone: PHONE },
      signal(),
    );
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.DEAL_NOT_FOUND);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("needs the permission to create activities", async () => {
    const { actor, person } = await setup();
    const r = await startCall(
      ctx.db,
      { ...actor, flags: new Set() },
      { personId: person.id, dealId: null, phone: PHONE },
      signal(),
    );
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.PERM_DENIED);
  });

  it("refuses a number that is not on the contact", async () => {
    const { actor, person, deal } = await setup();
    const r = await startCall(
      ctx.db,
      actor,
      { personId: person.id, dealId: deal.id, phone: "(21) 90000-0000" },
      signal(),
    );
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.TEL_NUMBER_INVALID);
  });

  it("asks to connect first when there is no account", async () => {
    const { person } = await setup();
    const other = await seedUser(ctx.db);
    const r = await startCall(
      ctx.db,
      actorOf(other),
      { personId: person.id, dealId: null, phone: PHONE },
      signal(),
    );
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.TEL_NOT_CONNECTED);
  });

  it("refuses a second call while the first is still being requested", async () => {
    const { actor, person } = await setup();
    const input = { personId: person.id, dealId: null, phone: PHONE };
    const [a, b] = await Promise.all([
      startCall(ctx.db, actor, input, signal()),
      startCall(ctx.db, actor, input, signal()),
    ]);
    const failed = [a, b].filter((r) => !r.ok);
    if (failed.length > 0)
      expect(!failed[0]!.ok && failed[0]!.error.id).toBe(ERROR_IDS.TEL_CALL_IN_PROGRESS);
    await ctx.db
      .update(telephonyCalls)
      .set({ status: "requested", createdAt: new Date() })
      .where(eq(telephonyCalls.userId, actor.id));
    const third = await startCall(ctx.db, actor, input, signal());
    expect(!third.ok && third.error.id).toBe(ERROR_IDS.TEL_CALL_IN_PROGRESS);
  });

  it("marks the account when api4com rejects the token", async () => {
    const { actor, person } = await setup();
    fakeApi4com({ callStatus: 401 });
    const r = await startCall(
      ctx.db,
      actor,
      { personId: person.id, dealId: null, phone: PHONE },
      signal(),
    );
    expect(!r.ok && r.error.id).toBe(ERROR_IDS.TEL_TOKEN_INVALID);
    expect((await getAccountStatus(ctx.db, actor.id, signal()))?.tokenInvalid).toBe(true);
    expect((await callRow(actor.id)).status).toBe("failed");
  });
});

describe("the hangup webhook", () => {
  async function placed() {
    const s = await setup();
    await startCall(
      ctx.db,
      s.actor,
      { personId: s.person.id, dealId: s.deal.id, phone: PHONE },
      signal(),
    );
    return { ...s, call: await callRow(s.actor.id) };
  }

  it("creates one completed call activity from the saved call, ignoring payload ids", async () => {
    const { actor, person, deal, call } = await placed();
    await recordHangup(ctx.db, actor.id, hangup(call.id), signal());
    const rows = await activitiesOf(actor.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      done: true,
      dealId: deal.id,
      personId: person.id,
      ownerId: actor.id,
      durationMinutes: 5,
    });
    expect(rows[0]?.note).toContain("Atendida");
    expect(rows[0]?.note).toContain("4 min 29 s");
    expect(rows[0]?.note).toContain("https://listener.api4com.com/files/listen/abc.mp3");
    expect(rows[0]?.note).not.toContain("<b>");
    const [updated] = await ctx.db.select().from(deals).where(eq(deals.id, deal.id));
    expect(updated?.lastActivityAt).not.toBeNull();
  });

  it("is idempotent when api4com resends, even at the same time", async () => {
    const { actor, call } = await placed();
    await Promise.all([
      recordHangup(ctx.db, actor.id, hangup(call.id), signal()),
      recordHangup(ctx.db, actor.id, hangup(call.id), signal()),
    ]);
    await recordHangup(ctx.db, actor.id, hangup(call.id), signal());
    expect(await activitiesOf(actor.id)).toHaveLength(1);
  });

  it("says not answered and omits the recording when there was no conversation", async () => {
    const { actor, call } = await placed();
    await recordHangup(
      ctx.db,
      actor.id,
      hangup(call.id, { duration: 0, hangupCause: "NO_ANSWER", answeredAt: null }),
      signal(),
    );
    const [row] = await activitiesOf(actor.id);
    expect(row?.note).toContain("Não atendida");
    expect(row?.note).not.toContain("listener.api4com.com");
  });

  it("writes nothing for an unknown reference, another user's path or the answer event", async () => {
    const { actor, call } = await placed();
    const other = await seedUser(ctx.db);
    await recordHangup(ctx.db, actor.id, hangup(crypto.randomUUID()), signal());
    await recordHangup(ctx.db, actor.id, hangup("nao-e-uuid"), signal());
    await recordHangup(ctx.db, other.id, hangup(call.id), signal());
    await recordHangup(
      ctx.db,
      actor.id,
      hangup(call.id, { eventType: "channel-answer" }),
      signal(),
    );
    expect(await activitiesOf(actor.id)).toHaveLength(0);
    expect(await activitiesOf(other.id)).toHaveLength(0);
  });

  it("drops a recording link that is not https", async () => {
    const { actor, call } = await placed();
    await recordHangup(
      ctx.db,
      actor.id,
      hangup(call.id, { recordUrl: "javascript:alert(1)" }),
      signal(),
    );
    const [row] = await activitiesOf(actor.id);
    expect(row?.note).not.toContain("javascript:");
  });
});
