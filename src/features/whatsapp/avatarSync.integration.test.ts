import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import { WHATSAPP_AVATAR_BATCH_SIZE } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { withTestDb } from "@/db/testing";
import { seedUser } from "@/db/testing/factories";
import { FakeStorageClient } from "@/features/files/storageFake";
import { err, ok } from "@/types/result";
import { serveAvatar } from "./avatarServe";
import { type AvatarSyncDeps, syncWhatsAppAvatars } from "./avatarSync";
import type { EvolutionClient } from "./evolutionClient";
import { processWebhook } from "./webhookHandler";
import { fakeEvolution, seedWhatsAppAccount, sig, upsertBody } from "./whatsapp.test-helpers";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PICTURE_URL = "https://pps.whatsapp.net/v/abc.jpg";

async function addConversation(db: Db, accountId: string, jid: string): Promise<void> {
  await processWebhook(
    db,
    { id: accountId, instanceName: "leadify-test", webhookSecret: "s" },
    upsertBody(`id-${jid}`, { conversation: "oi" }, { jid }),
    sig(),
  );
}

async function conversations(db: Db) {
  const rows = await db.execute(sql`SELECT id, remote_jid, contact_avatar_url AS url,
    contact_avatar_checked_at AS checked FROM whatsapp_conversations ORDER BY remote_jid`);
  return rows.rows as { id: string; remote_jid: string; url: string | null; checked: unknown }[];
}

const withPicture = (url: string | null) =>
  fakeEvolution({ fetchProfilePicture: () => Promise.resolve(ok(url)) });

function depsFor(db: Db, evo: EvolutionClient, storage = new FakeStorageClient()): AvatarSyncDeps {
  return {
    db,
    evo,
    storage,
    download: () => Promise.resolve({ bytes: JPEG, mime: "image/jpeg" }),
    sleep: () => Promise.resolve(),
  };
}

async function makeStale(db: Db): Promise<void> {
  await db.execute(
    sql`UPDATE whatsapp_conversations SET contact_avatar_checked_at = now() - interval '30 days'`,
  );
}

describe("whatsapp avatar sync", () => {
  it("stores the picture, points the conversation at the CRM route and serves members only", async () => {
    await withTestDb(async (db) => {
      const member = await seedUser(db);
      const outsider = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [member.id] });
      await addConversation(db, account.id, "5511999998888@s.whatsapp.net");
      const storage = new FakeStorageClient();

      await syncWhatsAppAvatars(depsFor(db, withPicture(PICTURE_URL).evo, storage), sig());

      const [conv] = await conversations(db);
      const id = conv?.id ?? "";
      expect(conv?.url).toMatch(new RegExp(`^/api/whatsapp/avatar/${id}\\?v=[0-9a-f]{16}$`));
      const served = await serveAvatar({ db, storage }, member.id, id, sig());
      expect(served.status).toBe(200);
      expect(served.headers.get("content-type")).toBe("image/jpeg");
      expect(served.headers.get("cache-control")).toBe("private, max-age=86400");
      expect(Buffer.from(await served.arrayBuffer())).toEqual(JPEG);
      expect((await serveAvatar({ db, storage }, outsider.id, id, sig())).status).toBe(404);
    });
  });

  it("does not ask again before the refresh interval, then clears a picture that was hidden", async () => {
    await withTestDb(async (db) => {
      const member = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [member.id] });
      await addConversation(db, account.id, "5511999998888@s.whatsapp.net");
      const storage = new FakeStorageClient();
      await syncWhatsAppAvatars(depsFor(db, withPicture(PICTURE_URL).evo, storage), sig());

      const hidden = fakeEvolution();
      await syncWhatsAppAvatars(depsFor(db, hidden.evo, storage), sig());
      expect(hidden.calls).toEqual([]);

      await makeStale(db);
      await syncWhatsAppAvatars(depsFor(db, hidden.evo, storage), sig());
      expect((await conversations(db))[0]?.url).toBeNull();
      expect(storage.deletedKeys).toHaveLength(1);
    });
  });

  it("keeps the current picture when Evolution fails and retries later", async () => {
    await withTestDb(async (db) => {
      const member = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [member.id] });
      await addConversation(db, account.id, "5511999998888@s.whatsapp.net");
      await syncWhatsAppAvatars(depsFor(db, withPicture(PICTURE_URL).evo), sig());
      const before = (await conversations(db))[0]?.url;
      await makeStale(db);
      const failing = fakeEvolution({
        fetchProfilePicture: () =>
          Promise.resolve(err(new AppError(ERROR_IDS.WA_EVOLUTION_HTTP_FAILED, "boom", {}))),
      });

      await syncWhatsAppAvatars(depsFor(db, failing.evo), sig());

      expect((await conversations(db))[0]?.url).toBe(before);
      const due = await db.execute(sql`SELECT
        contact_avatar_checked_at < now() - interval '6 days' AS soon
        FROM whatsapp_conversations`);
      expect((due.rows[0] as { soon: boolean }).soon).toBe(true);
    });
  });

  it("skips groups and disconnected numbers, and never exceeds one batch per run", async () => {
    await withTestDb(async (db) => {
      const member = await seedUser(db);
      const live = await seedWhatsAppAccount(db, { members: [member.id] });
      const off = await seedWhatsAppAccount(db, {
        members: [member.id],
        status: "disconnected",
      });
      await addConversation(db, off.id, "5511900000000@s.whatsapp.net");
      for (let i = 0; i <= WHATSAPP_AVATAR_BATCH_SIZE; i += 1)
        await addConversation(db, live.id, `55119${10000000 + i}@s.whatsapp.net`);
      await db.execute(sql`INSERT INTO whatsapp_conversations (account_id, remote_jid, is_group)
        VALUES (${live.id}::uuid, '123@g.us', true)`);
      const evo = fakeEvolution();

      await syncWhatsAppAvatars(depsFor(db, evo.evo), sig());

      expect(evo.calls).toHaveLength(WHATSAPP_AVATAR_BATCH_SIZE);
      const asked = evo.calls.map((c) => (c.args as { number: string }).number);
      expect(asked).not.toContain("123@g.us");
      expect(asked).not.toContain("5511900000000@s.whatsapp.net");
    });
  });
});
