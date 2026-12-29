import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { persons } from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { createDeal } from "@/features/deals/dealActions";
import { createSession, seedSettings } from "@/features/deals/dealMove.test-helpers";
import { openWhatsAppChat } from "./openChat";
import { processWebhook } from "./webhookHandler";
import { seedWhatsAppAccount, sig, upsertBody } from "./whatsapp.test-helpers";

type Db = Parameters<Parameters<typeof withTestDb>[0]>[0];

async function setup(db: Db) {
  await seedSettings(db);
  const u = await seedUser(db);
  const actor = {
    id: u.id,
    type: "admin" as const,
    isActive: true,
    flags: new Set<never>(),
    groupIds: new Set<string>(),
  };
  const [person] = await db
    .insert(persons)
    .values({ name: "Ana", ownerId: u.id, visibilityLevel: "all" })
    .returning();
  const pipe = await seedPipelineWithStages(db, ["A"]);
  const deal = await createDeal(
    db,
    createSession(u.id),
    { title: "D", pipelineId: pipe.pipeline.id, stageId: pipe.stages[0]?.id ?? "" },
    sig(),
  );
  if (!deal.ok || person === undefined) throw new Error("seed");
  const open = async (phone: string, accountId?: string) => {
    const r = await openWhatsAppChat(
      db,
      actor,
      { phone, personId: person.id, dealId: deal.value.id, accountId },
      sig(),
    );
    if (!r.ok) throw new Error(r.error.message);
    return r.value;
  };
  return { u, person, dealId: deal.value.id, open };
}

const conversations = async (db: Db) =>
  (
    await db.execute(
      sql`SELECT id, account_id, remote_jid, person_id, deal_id FROM whatsapp_conversations`,
    )
  ).rows as {
    id: string;
    account_id: string;
    remote_jid: string;
    person_id: string;
    deal_id: string;
  }[];

describe("openWhatsAppChat", () => {
  it("creates one empty conversation linked to the person and deal, and reuses it", async () => {
    await withTestDb(async (db) => {
      const { u, person, dealId, open } = await setup(db);
      const account = await seedWhatsAppAccount(db, { members: [u.id] });

      const first = await open("(11) 98765-4321");
      const again = await open("+55 11 8765-4321");

      const rows = await conversations(db);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        remote_jid: "5511987654321@s.whatsapp.net",
        person_id: person.id,
        deal_id: dealId,
      });
      expect(first).toEqual({ kind: "open", accountId: account.id, conversationId: rows[0]?.id });
      expect(again).toEqual(first);
      const messages = await db.execute(sql`SELECT 1 FROM whatsapp_messages`);
      expect(messages.rows).toHaveLength(0);
    });
  });

  it("keeps the reply in the same conversation when WhatsApp drops the ninth digit", async () => {
    await withTestDb(async (db) => {
      const { u, open } = await setup(db);
      const account = await seedWhatsAppAccount(db, { members: [u.id] });
      await open("11987654321");

      await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        upsertBody("R1", { conversation: "oi" }, { jid: "551187654321@s.whatsapp.net" }),
        sig(),
      );

      const rows = await conversations(db);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.remote_jid).toBe("551187654321@s.whatsapp.net");
    });
  });

  it("asks which number when several are connected and none has the conversation", async () => {
    await withTestDb(async (db) => {
      const { u, open } = await setup(db);
      const one = await seedWhatsAppAccount(db, { members: [u.id] });
      const two = await seedWhatsAppAccount(db, { members: [u.id] });

      const asked = await open("11987654321");
      expect(asked.kind).toBe("choose");
      expect(asked.kind === "choose" ? asked.accounts.map((a) => a.id).sort() : []).toEqual(
        [one.id, two.id].sort(),
      );
      expect(await conversations(db)).toHaveLength(0);

      const chosen = await open("11987654321", two.id);
      expect(chosen).toMatchObject({ kind: "open", accountId: two.id });
      expect(await open("11987654321")).toEqual(chosen);
    });
  });

  it("says there is no connected number, and refuses a number without area code", async () => {
    await withTestDb(async (db) => {
      const { u, open } = await setup(db);
      await seedWhatsAppAccount(db, { members: [u.id], status: "disconnected" });
      expect(await open("11987654321")).toEqual({ kind: "noAccount" });
      expect(await open("98765-4321")).toEqual({ kind: "invalidPhone" });
      expect(await conversations(db)).toHaveLength(0);
    });
  });
});
