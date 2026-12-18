import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { FakeStorageClient } from "@/features/files/storageFake";
import { applyStatuses } from "./ingest";
import { resolveMediaForActor } from "./mediaAccess";
import { markWhatsAppRead, whatsAppUnreadCount } from "./readState";
import {
  getWhatsAppConversation,
  listWhatsAppAccountsForActor,
  listWhatsAppConversations,
} from "./reads";
import { processWebhook, runMediaJobs } from "./webhookHandler";
import {
  fakeEvolution,
  firstConversationId,
  seedWhatsAppAccount,
  sig,
  upsertBody,
} from "./whatsapp.test-helpers";

const rowsOf = async (
  db: Parameters<Parameters<typeof withTestDb>[0]>[0],
  query: ReturnType<typeof sql>,
) => (await db.execute(query)).rows;

describe("whatsapp webhook ingestion", () => {
  it("stores a text message once, counts unread and links a new person and deal", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const { pipeline, stages } = await seedPipelineWithStages(db, ["Novo", "Contato"]);
      const account = await seedWhatsAppAccount(db, {
        members: [user.id],
        pipelineId: pipeline.id,
        stageId: stages[0]?.id,
        ownerId: user.id,
      });
      const body = upsertBody("M1", { conversation: "Oi, quero saber o preço" });
      await processWebhook(db, { ...account, webhookSecret: account.secret }, body, sig());
      await processWebhook(db, { ...account, webhookSecret: account.secret }, body, sig());
      const messages = await rowsOf(db, sql`SELECT * FROM whatsapp_messages`);
      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatchObject({
        type: "text",
        direction: "inbound",
        text: "Oi, quero saber o preço",
      });
      const conv = (await rowsOf(db, sql`SELECT * FROM whatsapp_conversations`))[0];
      expect(conv).toMatchObject({
        unread_count: 1,
        contact_phone: "5511999998888",
        contact_name: "Maria Souza",
      });
      expect(conv?.person_id).not.toBeNull();
      expect(conv?.deal_id).not.toBeNull();
      const deals = await rowsOf(db, sql`SELECT title, stage_id, owner_id, person_id FROM deals`);
      expect(deals).toHaveLength(1);
      expect(deals[0]).toMatchObject({
        title: "WhatsApp: Maria Souza",
        stage_id: stages[0]?.id,
        owner_id: user.id,
        person_id: conv?.person_id,
      });
      const persons = await rowsOf(db, sql`SELECT name, phones, owner_id FROM persons`);
      expect(persons).toHaveLength(1);
      expect(persons[0]).toMatchObject({ name: "Maria Souza", owner_id: user.id });
    });
  });

  it("matches an existing person by phone ignoring format and the ninth digit", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      await db.execute(sql`INSERT INTO persons (name, phones, owner_id, visibility_level)
        VALUES ('Maria Antiga', '[{"label":"Celular","value":"(11) 9999-8888"}]'::jsonb,
          ${user.id}::uuid, 'owner')`);
      const account = await seedWhatsAppAccount(db, { members: [user.id], ownerId: user.id });
      await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        upsertBody("M1", { conversation: "oi" }),
        sig(),
      );
      expect(await rowsOf(db, sql`SELECT id FROM persons`)).toHaveLength(1);
      const conv = (
        await rowsOf(db, sql`SELECT person_id, deal_id FROM whatsapp_conversations`)
      )[0];
      expect(conv?.person_id).not.toBeNull();
      expect(conv?.deal_id).toBeNull();
    });
  });

  it("downloads inbound media into storage and serves it only to members", async () => {
    await withTestDb(async (db) => {
      const member = await seedUser(db);
      const outsider = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [member.id], ownerId: member.id });
      const outcome = await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        upsertBody("IMG1", {
          imageMessage: { mimetype: "image/jpeg", caption: "foto", fileLength: 10 },
        }),
        sig(),
      );
      expect(outcome.mediaJobs).toHaveLength(1);
      const storage = new FakeStorageClient();
      const { evo } = fakeEvolution();
      await runMediaJobs({ db, storage, evo }, outcome.mediaJobs, sig());
      const msg = (
        await rowsOf(db, sql`SELECT id, media_key, media_mime, media_size FROM whatsapp_messages`)
      )[0];
      expect(msg?.media_key).toBe(`whatsapp/${account.id}/${String(msg?.id)}`);
      expect(msg?.media_size).toBe(Buffer.from("fake-bytes").length);
      expect(storage.calls.map((c) => c.method)).toContain("putObject");
      expect(
        await resolveMediaForActor(db, { actorId: member.id, messageId: String(msg?.id) }, sig()),
      ).not.toBeNull();
      expect(
        await resolveMediaForActor(db, { actorId: outsider.id, messageId: String(msg?.id) }, sig()),
      ).toBeNull();
    });
  });

  it("keeps the message when the media download fails", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [user.id], ownerId: user.id });
      const outcome = await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        upsertBody("DOC1", { documentMessage: { fileName: "a.pdf", mimetype: "application/pdf" } }),
        sig(),
      );
      const { evo } = fakeEvolution({
        getBase64FromMediaMessage: () =>
          Promise.resolve({ ok: false as const, error: new Error("boom") as never }),
      });
      await runMediaJobs({ db, storage: new FakeStorageClient(), evo }, outcome.mediaJobs, sig());
      const msg = (await rowsOf(db, sql`SELECT media_key, error, type FROM whatsapp_messages`))[0];
      expect(msg).toMatchObject({ media_key: null, type: "document" });
      expect(msg?.error).not.toBeNull();
    });
  });

  it("updates delivery status forward only", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [user.id] });
      await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        upsertBody("OUT1", { conversation: "do celular" }, { fromMe: true }),
        sig(),
      );
      const status = async () =>
        (await rowsOf(db, sql`SELECT status FROM whatsapp_messages`))[0]?.status;
      await applyStatuses(
        db,
        account,
        [{ waMessageId: "OUT1", remoteJid: null, fromMe: true, status: "read" }],
        sig(),
      );
      expect(await status()).toBe("read");
      await applyStatuses(
        db,
        account,
        [{ waMessageId: "OUT1", remoteJid: null, fromMe: true, status: "delivered" }],
        sig(),
      );
      expect(await status()).toBe("read");
    });
  });

  it("reads: members only, reactions folded into the target, mark read clears unread", async () => {
    await withTestDb(async (db) => {
      const member = await seedUser(db);
      const outsider = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [member.id], ownerId: member.id });
      const hook = { ...account, webhookSecret: account.secret };
      await processWebhook(db, hook, upsertBody("A1", { conversation: "primeira" }), sig());
      await processWebhook(
        db,
        hook,
        upsertBody("A2", {
          extendedTextMessage: { text: "resposta", contextInfo: { stanzaId: "A1" } },
        }),
        sig(),
      );
      await processWebhook(
        db,
        hook,
        upsertBody("R1", { reactionMessage: { key: { id: "A1" }, text: "👍" } }),
        sig(),
      );
      const conversationId = await firstConversationId(db, account.id);
      const detail = await getWhatsAppConversation(
        db,
        { actorId: member.id, conversationId },
        sig(),
      );
      if (!detail.ok) throw detail.error;
      expect(detail.value.messages.map((m) => m.text)).toEqual(["primeira", "resposta"]);
      expect(detail.value.messages[0]?.reactions).toEqual([{ emoji: "👍", direction: "inbound" }]);
      expect(detail.value.messages[1]?.quoted).toMatchObject({
        waMessageId: "A1",
        text: "primeira",
      });
      expect(detail.value.conversation.unreadCount).toBe(2);
      expect(detail.value.canReply).toBe(true);

      const hidden = await getWhatsAppConversation(
        db,
        { actorId: outsider.id, conversationId },
        sig(),
      );
      expect(hidden.ok).toBe(false);
      expect(await listWhatsAppAccountsForActor(db, outsider.id, sig())).toEqual([]);
      const denied = await listWhatsAppConversations(
        db,
        { actorId: outsider.id, accountId: account.id, view: "inbox" },
        sig(),
      );
      expect(denied.ok).toBe(false);

      const list = await listWhatsAppConversations(
        db,
        { actorId: member.id, view: "inbox" },
        sig(),
      );
      expect(list.ok && list.value.rows).toHaveLength(1);
      expect(await whatsAppUnreadCount(db, { actorId: member.id }, sig())).toBe(1);
      const { evo, calls } = fakeEvolution();
      const read = await markWhatsAppRead(db, { actorId: member.id, conversationId }, evo, sig());
      expect(read.ok).toBe(true);
      expect(calls.map((c) => c.method)).toEqual(["markRead"]);
      expect(await whatsAppUnreadCount(db, { actorId: member.id }, sig())).toBe(0);
    });
  });

  it("connection updates set status and phone", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const account = await seedWhatsAppAccount(db, { members: [user.id], status: "disconnected" });
      await processWebhook(
        db,
        { ...account, webhookSecret: account.secret },
        {
          event: "connection.update",
          data: { state: "open", wuid: "5511988887777@s.whatsapp.net" },
        },
        sig(),
      );
      const row = (await rowsOf(db, sql`SELECT status, phone FROM whatsapp_accounts`))[0];
      expect(row).toMatchObject({ status: "connected", phone: "5511988887777" });
    });
  });
});
