import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { FakeStorageClient } from "@/features/files/storageFake";
import type { PermSetUser } from "@/features/permissions/effective";
import { createWhatsAppAccount, deleteWhatsAppAccount, setWhatsAppMembers } from "./admin";
import { listDealWhatsAppConversations, listPersonWhatsAppConversations } from "./dealReads";
import { createDealFromConversation, linkWhatsAppPerson } from "./funnelLinks";
import { applyStatuses } from "./ingest";
import { assignWhatsAppConversation } from "./readState";
import { sendWhatsAppMessage, sendWhatsAppReaction } from "./send";
import { processWebhook } from "./webhookHandler";
import {
  fakeEvolution,
  firstConversationId,
  seedWhatsAppAccount,
  sig,
  upsertBody,
} from "./whatsapp.test-helpers";

type TestDb = Parameters<Parameters<typeof withTestDb>[0]>[0];

const rowsOf = async (db: TestDb, query: ReturnType<typeof sql>) => (await db.execute(query)).rows;

const asActor = (user: { id: string; isAdmin: boolean }, flags: string[] = []): PermSetUser =>
  ({
    id: user.id,
    type: user.isAdmin ? "admin" : "regular",
    isActive: true,
    groupIds: new Set<string>(),
    flags: new Set(flags),
  }) as PermSetUser;

async function seedConversation(
  db: TestDb,
  memberId: string,
  opts: { status?: "connected" | "disconnected" } = {},
) {
  const account = await seedWhatsAppAccount(db, {
    members: [memberId],
    ownerId: memberId,
    status: opts.status,
  });
  await processWebhook(
    db,
    { ...account, webhookSecret: account.secret },
    upsertBody("IN1", { conversation: "oi" }),
    sig(),
  );
  return { account, conversationId: await firstConversationId(db, account.id) };
}

describe("whatsapp sending", () => {
  it("sends text, stores the real wa id and then follows delivery status", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const { account, conversationId } = await seedConversation(db, user.id);
      const { evo, calls } = fakeEvolution();
      const r = await sendWhatsAppMessage(
        { db, evo, storage: new FakeStorageClient() },
        user,
        { conversationId, kind: "text", text: "Olá!", quotedMessageId: null, file: null },
        sig(),
      );
      expect(r.ok && r.value.status).toBe("sent");
      expect(calls[0]).toMatchObject({
        method: "sendText",
        args: { number: "5511999998888", text: "Olá!" },
      });
      const sent = (
        await rowsOf(db, sql`SELECT * FROM whatsapp_messages WHERE direction = 'outbound'`)
      )[0];
      expect(sent).toMatchObject({
        wa_message_id: "WA-SENT-1",
        status: "sent",
        sent_by_user_id: user.id,
      });
      await applyStatuses(
        db,
        account,
        [{ waMessageId: "WA-SENT-1", remoteJid: null, fromMe: true, status: "read" }],
        sig(),
      );
      expect(
        (
          await rowsOf(db, sql`SELECT status FROM whatsapp_messages WHERE direction = 'outbound'`)
        )[0]?.status,
      ).toBe("read");
      expect(
        (await rowsOf(db, sql`SELECT unread_count FROM whatsapp_conversations`))[0]?.unread_count,
      ).toBe(0);
    });
  });

  it("merges when the SEND_MESSAGE webhook arrives before the response is stored", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const { account, conversationId } = await seedConversation(db, user.id);
      const { evo } = fakeEvolution({
        sendText: async () => {
          await processWebhook(
            db,
            { ...account, webhookSecret: account.secret },
            upsertBody("WA-SENT-1", { conversation: "Olá!" }, { fromMe: true }),
            sig(),
          );
          return { ok: true as const, value: { waMessageId: "WA-SENT-1", remoteJid: null } };
        },
      });
      await sendWhatsAppMessage(
        { db, evo, storage: new FakeStorageClient() },
        user,
        { conversationId, kind: "text", text: "Olá!", quotedMessageId: null, file: null },
        sig(),
      );
      const out = await rowsOf(
        db,
        sql`SELECT sent_by_user_id FROM whatsapp_messages WHERE direction = 'outbound'`,
      );
      expect(out).toHaveLength(1);
      expect(out[0]?.sent_by_user_id).toBe(user.id);
    });
  });

  it("stores outbound media, marks failures with a readable error and blocks outsiders", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const outsider = await seedUser(db);
      const { conversationId } = await seedConversation(db, user.id);
      const storage = new FakeStorageClient();
      const ok = fakeEvolution();
      const file = { bytes: Buffer.from("png"), mime: "image/png", name: "a.png" };
      const sentMedia = await sendWhatsAppMessage(
        { db, evo: ok.evo, storage },
        user,
        { conversationId, kind: "image", text: "legenda", quotedMessageId: null, file },
        sig(),
      );
      expect(sentMedia.ok && sentMedia.value.status).toBe("sent");
      expect(storage.calls.map((c) => c.method)).toContain("putObject");
      expect(ok.calls[0]?.method).toBe("sendMedia");
      const mediaRow = (
        await rowsOf(db, sql`SELECT media_key, type FROM whatsapp_messages WHERE type = 'image'`)
      )[0];
      expect(mediaRow?.media_key).not.toBeNull();

      const failing = fakeEvolution({
        sendText: () =>
          Promise.resolve({
            ok: false as const,
            error: { id: "E_WA_002", message: "x", name: "AppError" } as never,
          }),
      });
      const failed = await sendWhatsAppMessage(
        { db, evo: failing.evo, storage },
        user,
        { conversationId, kind: "text", text: "vai falhar", quotedMessageId: null, file: null },
        sig(),
      );
      expect(failed.ok && failed.value.status).toBe("failed");
      expect(failed.ok && failed.value.error).toContain("Tente novamente");
      expect(
        (await rowsOf(db, sql`SELECT status FROM whatsapp_messages WHERE text = 'vai falhar'`))[0]
          ?.status,
      ).toBe("failed");

      const denied = await sendWhatsAppMessage(
        { db, evo: ok.evo, storage },
        outsider,
        { conversationId, kind: "text", text: "intruso", quotedMessageId: null, file: null },
        sig(),
      );
      expect(!denied.ok && denied.error.id).toBe("E_WA_005");
    });
  });

  it("refuses to send while the account is disconnected", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const { conversationId } = await seedConversation(db, user.id, { status: "disconnected" });
      const { evo, calls } = fakeEvolution();
      const r = await sendWhatsAppMessage(
        { db, evo, storage: new FakeStorageClient() },
        user,
        { conversationId, kind: "text", text: "oi", quotedMessageId: null, file: null },
        sig(),
      );
      expect(!r.ok && r.error.id).toBe("E_WA_009");
      expect(calls).toHaveLength(0);
    });
  });

  it("reacts to a message and folds it into the reactions", async () => {
    await withTestDb(async (db) => {
      const user = await seedUser(db);
      const { conversationId } = await seedConversation(db, user.id);
      const target = (
        await rowsOf(
          db,
          sql`SELECT id FROM whatsapp_messages WHERE conversation_id = ${conversationId}::uuid`,
        )
      )[0];
      const { evo, calls } = fakeEvolution();
      const r = await sendWhatsAppReaction(
        { db, evo },
        user,
        { messageId: String(target?.id), emoji: "❤️" },
        sig(),
      );
      expect(r.ok).toBe(true);
      expect(calls[0]).toMatchObject({
        method: "sendReaction",
        args: {
          key: { remoteJid: "5511999998888@s.whatsapp.net", fromMe: false, id: "IN1" },
          emoji: "❤️",
        },
      });
    });
  });
});

describe("funnel links and sharing", () => {
  it("creates a deal from a conversation, lists it on the deal and person, and assigns a member", async () => {
    await withTestDb(async (db) => {
      const admin = await seedUser(db, { isAdmin: true });
      const colleague = await seedUser(db);
      const { pipeline, stages } = await seedPipelineWithStages(db, ["Novo"]);
      const { conversationId } = await seedConversation(db, admin.id);
      await db.execute(sql`INSERT INTO whatsapp_account_members (account_id, user_id)
        SELECT account_id, ${colleague.id}::uuid FROM whatsapp_conversations WHERE id = ${conversationId}::uuid`);
      const made = await createDealFromConversation(
        db,
        asActor(admin),
        { conversationId, pipelineId: pipeline.id, stageId: stages[0]?.id ?? "" },
        sig(),
      );
      if (!made.ok) throw made.error;
      const conv = (
        await rowsOf(db, sql`SELECT person_id, deal_id FROM whatsapp_conversations`)
      )[0];
      expect(conv?.deal_id).toBe(made.value.dealId);
      const forDeal = await listDealWhatsAppConversations(
        db,
        asActor(admin),
        made.value.dealId,
        sig(),
      );
      expect(forDeal.map((c) => c.id)).toEqual([conversationId]);
      const forPerson = await listPersonWhatsAppConversations(
        db,
        asActor(admin),
        String(conv?.person_id),
        sig(),
      );
      expect(forPerson).toHaveLength(1);
      const stranger = await seedUser(db);
      expect(
        await listDealWhatsAppConversations(db, asActor(stranger), made.value.dealId, sig()),
      ).toEqual([]);
      const assigned = await assignWhatsAppConversation(
        db,
        { actorId: admin.id, conversationId, userId: colleague.id },
        sig(),
      );
      expect(assigned.ok).toBe(true);
      const bad = await assignWhatsAppConversation(
        db,
        { actorId: admin.id, conversationId, userId: stranger.id },
        sig(),
      );
      expect(bad.ok).toBe(false);
    });
  });

  it("links a person manually", async () => {
    await withTestDb(async (db) => {
      const admin = await seedUser(db, { isAdmin: true });
      const { conversationId } = await seedConversation(db, admin.id);
      const [person] = (
        await db.execute(sql`INSERT INTO persons (name, owner_id, visibility_level)
          VALUES ('Outra Pessoa', ${admin.id}::uuid, 'all') RETURNING id`)
      ).rows as { id: string }[];
      const r = await linkWhatsAppPerson(
        db,
        asActor(admin),
        { conversationId, personId: String(person?.id) },
        sig(),
      );
      expect(r.ok).toBe(true);
      expect(
        (await rowsOf(db, sql`SELECT person_id FROM whatsapp_conversations`))[0]?.person_id,
      ).toBe(person?.id);
    });
  });
});

describe("account administration", () => {
  const deps = (db: TestDb, evo: ReturnType<typeof fakeEvolution>["evo"]) => ({
    db,
    evo,
    instancePrefix: "leadify",
    webhookUrlFor: (id: string, secret: string) =>
      `https://crm.test/api/whatsapp/webhook/${id}/${secret}`,
  });

  it("only admins or managers create accounts; token is encrypted and never listed", async () => {
    await withTestDb(async (db) => {
      const admin = await seedUser(db, { isAdmin: true });
      const regular = await seedUser(db);
      const { evo, calls } = fakeEvolution();
      const denied = await createWhatsAppAccount(
        deps(db, evo),
        asActor(regular),
        {
          displayName: "Vendas",
          memberUserIds: [regular.id],
          defaultPipelineId: null,
          defaultStageId: null,
          defaultOwnerUserId: null,
        },
        sig(),
      );
      expect(!denied.ok && denied.error.id).toBe("E_WA_012");
      const created = await createWhatsAppAccount(
        deps(db, evo),
        asActor(admin),
        {
          displayName: "Vendas",
          memberUserIds: [regular.id],
          defaultPipelineId: null,
          defaultStageId: null,
          defaultOwnerUserId: null,
        },
        sig(),
      );
      if (!created.ok) throw created.error;
      expect(created.value.qr?.base64).toBe("data:image/png;base64,QR");
      expect(created.value.account.memberUserIds).toEqual([regular.id]);
      expect(JSON.stringify(created.value)).not.toContain("instance-token");
      expect(JSON.stringify(created.value)).not.toContain("webhook");
      const call = calls[0]?.args as { instanceName: string; webhookUrl: string };
      expect(call.instanceName.startsWith("leadify-")).toBe(true);
      expect(call.webhookUrl).toContain(`/api/whatsapp/webhook/${created.value.account.id}/`);
      const stored = (await rowsOf(db, sql`SELECT instance_token_enc FROM whatsapp_accounts`))[0];
      expect(Buffer.isBuffer(stored?.instance_token_enc)).toBe(true);
      expect(String(stored?.instance_token_enc)).not.toContain("instance-token");
      const moved = await setWhatsAppMembers(
        deps(db, evo),
        asActor(admin),
        { accountId: created.value.account.id, memberUserIds: [admin.id] },
        sig(),
      );
      expect(moved.ok && moved.value.memberUserIds).toEqual([admin.id]);
      const removed = await deleteWhatsAppAccount(
        { ...deps(db, evo), storage: new FakeStorageClient() },
        asActor(admin),
        created.value.account.id,
        sig(),
      );
      expect(removed.ok).toBe(true);
      expect(calls.map((c) => c.method)).toContain("deleteInstance");
      expect(await rowsOf(db, sql`SELECT id FROM whatsapp_accounts`)).toEqual([]);
    });
  });

  it("rolls back the local account when Evolution refuses to create the instance", async () => {
    await withTestDb(async (db) => {
      const admin = await seedUser(db, { isAdmin: true });
      const { evo } = fakeEvolution({
        createInstance: () =>
          Promise.resolve({ ok: false as const, error: { id: "E_WA_001" } as never }),
      });
      const r = await createWhatsAppAccount(
        deps(db, evo),
        asActor(admin),
        {
          displayName: "X",
          memberUserIds: [],
          defaultPipelineId: null,
          defaultStageId: null,
          defaultOwnerUserId: null,
        },
        sig(),
      );
      expect(r.ok).toBe(false);
      expect(await rowsOf(db, sql`SELECT id FROM whatsapp_accounts`)).toEqual([]);
    });
  });
});
