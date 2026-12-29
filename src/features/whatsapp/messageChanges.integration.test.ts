import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { withTestDb } from "@/db/testing";
import { seedUser } from "@/db/testing/factories";
import type { PermSetUser } from "@/features/permissions/effective";
import { err } from "@/types/result";
import { resolveMediaForActor } from "./mediaAccess";
import { deleteWhatsAppMessage, editWhatsAppMessage } from "./messageChanges";
import { readMessagesPage } from "./messageRows";
import { processWebhook } from "./webhookHandler";
import {
  fakeEvolution,
  firstConversationId,
  seedWhatsAppAccount,
  sig,
  upsertBody,
} from "./whatsapp.test-helpers";

const JID = "5511999998888@s.whatsapp.net";

const actorOf = (user: { id: string }, type: "admin" | "regular" = "regular"): PermSetUser =>
  ({ id: user.id, type, flags: new Set() }) as unknown as PermSetUser;

async function setup(db: Db, ageMinutes = 1) {
  const author = await seedUser(db);
  const other = await seedUser(db);
  const account = await seedWhatsAppAccount(db, { members: [author.id, other.id] });
  const hook = { id: account.id, instanceName: account.instanceName, webhookSecret: "s" };
  await processWebhook(
    db,
    hook,
    upsertBody("WA-OUT", { conversation: "ola" }, { jid: JID, fromMe: true }),
    sig(),
  );
  await db.execute(sql`UPDATE whatsapp_messages SET sent_by_user_id = ${author.id}::uuid,
    sent_at = now() - make_interval(mins => ${ageMinutes}), media_key = 'whatsapp/k'
    WHERE wa_message_id = 'WA-OUT'`);
  const conversationId = await firstConversationId(db, account.id);
  const found = await db.execute(sql`SELECT id FROM whatsapp_messages`);
  const messageId = (found.rows[0] as { id: string }).id;
  return { author, other, account, hook, conversationId, messageId };
}

async function stored(db: Db) {
  const rows = await db.execute(sql`SELECT m.text, m.edited_at, m.deleted_at,
    c.last_message_preview AS preview
    FROM whatsapp_messages m JOIN whatsapp_conversations c ON c.id = m.conversation_id`);
  return rows.rows[0] as {
    text: string | null;
    edited_at: unknown;
    deleted_at: unknown;
    preview: string;
  };
}

async function shown(db: Db, conversationId: string) {
  const page = await readMessagesPage(db, { conversationId }, sig());
  if (!page.ok) throw page.error;
  return page.value.messages[0];
}

const failing = () => Promise.resolve(err(new AppError(ERROR_IDS.WA_EVOLUTION_HTTP_FAILED, "x")));

describe("editWhatsAppMessage", () => {
  it("edits the author's own recent text and marks it edited", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const { evo, calls } = fakeEvolution();

      const r = await editWhatsAppMessage(
        { db, evo },
        actorOf(s.author),
        { messageId: s.messageId, text: " corrigido " },
        sig(),
      );

      expect(r.ok).toBe(true);
      expect(calls[0]).toEqual({
        method: "updateMessage",
        args: {
          instanceName: s.account.instanceName,
          number: JID,
          key: { remoteJid: JID, fromMe: true, id: "WA-OUT" },
          text: "corrigido",
        },
      });
      expect(await stored(db)).toMatchObject({ text: "corrigido", preview: "corrigido" });
      expect((await shown(db, s.conversationId))?.editedAt).not.toBeNull();
    });
  });

  it("changes nothing when Evolution fails", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const { evo } = fakeEvolution({ updateMessage: failing, deleteForEveryone: failing });
      const deps = { db, evo };
      const actor = actorOf(s.author);

      const edit = await editWhatsAppMessage(
        deps,
        actor,
        { messageId: s.messageId, text: "novo" },
        sig(),
      );
      const removal = await deleteWhatsAppMessage(deps, actor, { messageId: s.messageId }, sig());

      expect(edit.ok || removal.ok).toBe(false);
      expect(await stored(db)).toMatchObject({ text: "ola", edited_at: null, deleted_at: null });
    });
  });

  it("refuses after 15 minutes, while deleting is still allowed", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db, 16);
      const { evo, calls } = fakeEvolution();
      const actor = actorOf(s.author);

      const edit = await editWhatsAppMessage(
        { db, evo },
        actor,
        { messageId: s.messageId, text: "tarde" },
        sig(),
      );
      expect(edit.ok).toBe(false);
      expect(calls).toEqual([]);
      const removal = await deleteWhatsAppMessage(
        { db, evo },
        actor,
        { messageId: s.messageId },
        sig(),
      );
      expect(removal.ok).toBe(true);
    });
  });

  it("lets only the author or a WhatsApp manager change a message, and only members", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const outsider = await seedUser(db);
      const { evo, calls } = fakeEvolution();
      const attempt = (actor: PermSetUser) =>
        deleteWhatsAppMessage({ db, evo }, actor, { messageId: s.messageId }, sig());

      expect((await attempt(actorOf(s.other))).ok).toBe(false);
      expect((await attempt(actorOf(outsider, "admin"))).ok).toBe(false);
      expect(calls).toEqual([]);
      expect((await attempt(actorOf(s.other, "admin"))).ok).toBe(true);
    });
  });
});

describe("deleteWhatsAppMessage", () => {
  it("keeps the row but hides its content and media", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      const { evo, calls } = fakeEvolution();

      await deleteWhatsAppMessage(
        { db, evo },
        actorOf(s.author),
        { messageId: s.messageId },
        sig(),
      );

      expect(calls[0]).toEqual({
        method: "deleteForEveryone",
        args: {
          instanceName: s.account.instanceName,
          key: { remoteJid: JID, fromMe: true, id: "WA-OUT" },
        },
      });
      expect(await stored(db)).toMatchObject({ text: "ola", preview: "Mensagem apagada" });
      expect(await shown(db, s.conversationId)).toMatchObject({
        deleted: true,
        text: null,
        media: null,
      });
      const media = await resolveMediaForActor(
        db,
        { actorId: s.author.id, messageId: s.messageId },
        sig(),
      );
      expect(media).toBeNull();
    });
  });

  it("refuses after two days", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db, 48 * 60 + 1);
      const { evo, calls } = fakeEvolution();
      const r = await deleteWhatsAppMessage(
        { db, evo },
        actorOf(s.author),
        { messageId: s.messageId },
        sig(),
      );
      expect(r.ok).toBe(false);
      expect(calls).toEqual([]);
    });
  });
});

describe("changes made on the phone", () => {
  const key = { remoteJid: JID, fromMe: true, id: "WA-OUT" };

  it("applies messages.edited", async () => {
    await withTestDb(async (db) => {
      const s = await setup(db);
      await processWebhook(
        db,
        s.hook,
        { event: "messages.edited", data: { key, editedMessage: { conversation: "no celular" } } },
        sig(),
      );
      const row = await stored(db);
      expect(row).toMatchObject({ text: "no celular", preview: "no celular" });
      expect(row.edited_at).not.toBeNull();
    });
  });

  it("applies messages.delete and the revoke that arrives as an edit", async () => {
    await withTestDb(async (db) => {
      for (const body of [
        { event: "messages.delete", data: { ...key, status: "DELETED" } },
        { event: "MESSAGES_DELETE", data: { id: "db-row", key, status: "DELETED" } },
        { event: "messages.edited", data: { key, type: "REVOKE" } },
      ]) {
        await db.execute(sql`DELETE FROM whatsapp_accounts`);
        const s = await setup(db);
        await processWebhook(db, s.hook, body, sig());
        expect((await stored(db)).deleted_at).not.toBeNull();
      }
    });
  });
});
