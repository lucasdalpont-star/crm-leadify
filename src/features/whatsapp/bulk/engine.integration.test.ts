import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withTestDb } from "@/db/testing";
import { seedUser } from "@/db/testing/factories";
import { FakeStorageClient } from "@/features/files/storageFake";
import { processWebhook } from "../webhookHandler";
import { fakeEvolution, seedWhatsAppAccount, sig, upsertBody } from "../whatsapp.test-helpers";
import { analyzeUpload } from "./analyze";
import { type EngineDeps, runBulkTick } from "./engine";
import { changeCampaignState, createCampaign, getCampaign } from "./store";

const settings = {
  intervalMinSeconds: 20,
  intervalMaxSeconds: 60,
  dailyLimit: 2,
  windowStartHour: 8,
  windowEndHour: 20,
};

const NOON = new Date("2026-03-10T15:00:00Z");

describe("bulk campaign engine", () => {
  it("sends in order, respects the daily limit, resumes next day and honors opt-out", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db, {});
      const account = await seedWhatsAppAccount(db, { members: [user.id], ownerId: user.id });
      const { evo, calls } = fakeEvolution();
      let clock = NOON;
      const deps: EngineDeps = {
        send: { db, evo, storage: new FakeStorageClient() },
        now: () => clock,
        sleep: () => Promise.resolve(),
        random: () => 0,
      };
      const csv = "telefone;nome\n11999990001;Maria\n21988880002;João\n31977770003;Ana\n";
      const analyzed = await analyzeUpload(db, { csv, template: "Oi {{nome}}" }, sig());
      if (!analyzed.ok) throw analyzed.error;
      const created = await createCampaign(
        db,
        {
          actorId: user.id,
          accountId: account.id,
          name: "teste",
          messageTemplate: "Oi {{nome}}",
          settings,
          recipients: analyzed.value.sheet.recipients,
          invalidCount: 0,
          duplicateCount: 0,
        },
        sig(),
      );
      if (!created.ok) throw created.error;
      const campaignId = created.value.id;
      await changeCampaignState(db, { actorId: user.id, campaignId, action: "start" }, sig());

      await db.execute(sql`UPDATE whatsapp_bulk_campaigns SET next_send_at = NULL`);
      const tick = async (): Promise<void> => {
        await runBulkTick(deps, 1000, sig());
        clock = new Date(clock.getTime() + 61_000);
      };
      await tick();
      await tick();
      await tick();
      const afterLimit = await getCampaign(db, { actorId: user.id, campaignId }, sig());
      if (!afterLimit.ok) throw afterLimit.error;
      expect(afterLimit.value.sent).toBe(2);
      expect(afterLimit.value.pending).toBe(1);
      expect(calls.filter((c) => c.method === "sendText")).toHaveLength(2);

      await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        upsertBody("OPT1", { conversation: "SAIR" }, { jid: "5531977770003@s.whatsapp.net" }),
        sig(),
      );
      clock = new Date("2026-03-11T15:00:00Z");
      await tick();
      const done = await getCampaign(db, { actorId: user.id, campaignId }, sig());
      if (!done.ok) throw done.error;
      expect(done.value.pending).toBe(0);
      expect(done.value.skipped).toBe(1);
      expect(calls.filter((c) => c.method === "sendText")).toHaveLength(2);
      const messages = await db.execute(
        sql`SELECT count(*)::int AS n FROM whatsapp_messages WHERE direction = 'outbound'`,
      );
      expect((messages.rows[0] as { n: number }).n).toBe(2);
    });
  });
});
