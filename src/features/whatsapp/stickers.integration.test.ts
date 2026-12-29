import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { withTestDb } from "@/db/testing";
import { seedUser } from "@/db/testing/factories";
import { FakeStorageClient } from "@/features/files/storageFake";
import { readMessagesPage } from "./messageRows";
import { listStickers, sendStoredSticker, setStickerFavorite } from "./stickers";
import { processWebhook, runMediaJobs } from "./webhookHandler";
import {
  fakeEvolution,
  firstConversationId,
  seedWhatsAppAccount,
  sig,
  upsertBody,
} from "./whatsapp.test-helpers";

const sticker = (mimetype = "image/webp") => ({ stickerMessage: { mimetype, isAnimated: true } });

async function setup(db: Db) {
  const member = await seedUser(db);
  const outsider = await seedUser(db);
  const account = await seedWhatsAppAccount(db, { members: [member.id] });
  const storage = new FakeStorageClient();
  const hook = { id: account.id, instanceName: account.instanceName, webhookSecret: "s" };
  const receive = async (id: string, bytes: string, ageSeconds: number) => {
    const { evo } = fakeEvolution({
      getBase64FromMediaMessage: () =>
        Promise.resolve({
          ok: true as const,
          value: {
            base64: Buffer.from(bytes).toString("base64"),
            mimetype: "image/webp",
            fileName: null,
          },
        }),
    });
    const ts = Math.floor(Date.now() / 1000) - ageSeconds;
    const outcome = await processWebhook(db, hook, upsertBody(id, sticker(), { ts }), sig());
    await runMediaJobs({ db, storage, evo }, outcome.mediaJobs, sig());
  };
  await receive("S1", "gato", 300);
  await receive("S2", "cachorro", 200);
  await receive("S3", "gato", 100);
  const conversationId = await firstConversationId(db, account.id);
  return { member, outsider, account, storage, conversationId };
}

describe("sticker collection", () => {
  it("lists each received sticker once, newest first, for members only", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const mine = await listStickers(
        db,
        { actorId: s.member.id, conversationId: s.conversationId },
        sig(),
      );
      const page = await readMessagesPage(db, { conversationId: s.conversationId }, sig());
      if (!page.ok) throw page.error;
      const [, dog, cat] = page.value.messages;
      expect(page.value.messages.map((m) => m.type)).toEqual(["sticker", "sticker", "sticker"]);
      expect(mine).toEqual([
        { messageId: cat?.id, url: cat?.media?.url, favorite: false },
        { messageId: dog?.id, url: dog?.media?.url, favorite: false },
      ]);
      expect(
        await listStickers(db, { actorId: s.outsider.id, conversationId: s.conversationId }, sig()),
      ).toEqual([]);
    });
  });

  it("puts favorites first and marks every copy of the same sticker", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const args = { actorId: s.member.id, conversationId: s.conversationId };
      const dog = (await listStickers(db, args, sig()))[1];

      const done = await setStickerFavorite(
        db,
        { actorId: s.member.id, messageId: dog?.messageId ?? "", favorite: true },
        sig(),
      );

      expect(done.ok).toBe(true);
      expect((await listStickers(db, args, sig())).map((x) => x.favorite)).toEqual([true, false]);
      expect((await listStickers(db, args, sig()))[0]?.messageId).toBe(dog?.messageId);
      const denied = await setStickerFavorite(
        db,
        { actorId: s.outsider.id, messageId: dog?.messageId ?? "", favorite: false },
        sig(),
      );
      expect(denied.ok).toBe(false);
    });
  });

  it("resends a stored sticker untouched and keeps it as one collection item", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const args = { actorId: s.member.id, conversationId: s.conversationId };
      const cat = (await listStickers(db, args, sig()))[0];
      const { evo, calls } = fakeEvolution();

      const r = await sendStoredSticker(
        { db, evo, storage: s.storage },
        { id: s.member.id },
        { conversationId: s.conversationId, stickerMessageId: cat?.messageId ?? "" },
        sig(),
      );

      expect(r.ok).toBe(true);
      expect(calls[0]).toMatchObject({
        method: "sendSticker",
        args: { base64: Buffer.from("gato").toString("base64"), alreadyWebp: true },
      });
      expect(await listStickers(db, args, sig())).toHaveLength(2);
      const count = await db.execute(sql`SELECT count(*)::int AS n FROM whatsapp_messages`);
      expect((count.rows[0] as { n: number }).n).toBe(4);
    });
  });

  it("refuses to send a sticker from a number the user cannot access", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const cat = (
        await listStickers(db, { actorId: s.member.id, conversationId: s.conversationId }, sig())
      )[0];
      const { evo, calls } = fakeEvolution();
      const r = await sendStoredSticker(
        { db, evo, storage: s.storage },
        { id: s.outsider.id },
        { conversationId: s.conversationId, stickerMessageId: cat?.messageId ?? "" },
        sig(),
      );
      expect(r.ok).toBe(false);
      expect(calls).toEqual([]);
    });
  });
});
