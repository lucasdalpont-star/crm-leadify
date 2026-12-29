import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { notifications } from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { backfillTokens, mintTokensForSend } from "./tracking";
import { recordEvent } from "./trackingRecord";

const sig = () => AbortSignal.timeout(20_000);

interface WorldOptions {
  withDeal?: boolean;
  dealOwnerActive?: boolean;
  teamMailbox?: boolean;
}

async function insertId(db: Db, query: ReturnType<typeof sql>): Promise<string> {
  return ((await db.execute(query)).rows[0] as { id: string }).id;
}

async function world(db: Db, options: WorldOptions = {}) {
  const sender = await seedUser(db);
  const dealOwner = await seedUser(db);
  if (options.dealOwnerActive === false)
    await db.execute(sql`UPDATE users SET is_active = false WHERE id = ${dealOwner.id}`);
  const accountId = options.teamMailbox
    ? await insertId(
        db,
        sql`INSERT INTO email_accounts (kind, email_address, provider, provider_base_url,
            provider_credentials_enc, status)
          VALUES ('team', 'crm@example.com', 'imap', 'imap.example.com', '\\x00'::bytea, 'connected')
          RETURNING id`,
      )
    : await insertId(
        db,
        sql`INSERT INTO email_accounts (user_id, email_address)
          VALUES (${sender.id}, 'me@example.com') RETURNING id`,
      );
  if (options.teamMailbox)
    await db.execute(sql`INSERT INTO email_account_members (account_id, user_id)
      VALUES (${accountId}, ${sender.id})`);
  const personId = await insertId(
    db,
    sql`INSERT INTO persons (name, primary_email, owner_id, visibility_level)
      VALUES ('Ana Cliente', 'ana@cliente.com', ${sender.id}, 'all') RETURNING id`,
  );
  let dealId: string | null = null;
  if (options.withDeal !== false) {
    const { pipeline, stages } = await seedPipelineWithStages(db, ["Novo"]);
    dealId = await insertId(
      db,
      sql`INSERT INTO deals (title, pipeline_id, stage_id, person_id, owner_id, visibility_level)
        VALUES ('Clinica Sorriso', ${pipeline.id}, ${stages[0]?.id}, ${personId}, ${dealOwner.id}, 'all')
        RETURNING id`,
    );
  }
  const threadId = await insertId(
    db,
    sql`INSERT INTO email_threads (provider_thread_id, account_id, person_id, deal_id)
      VALUES ('t1', ${accountId}, ${personId}, ${dealId}) RETURNING id`,
  );
  const messageId = await insertId(
    db,
    sql`INSERT INTO email_messages (thread_id, account_id, provider_message_id, direction,
        from_email, sent_by_user_id)
      VALUES (${threadId}, ${accountId}, 'm1', 'outbound', 'me@example.com', ${sender.id})
      RETURNING id`,
  );
  const attemptId = await insertId(
    db,
    sql`INSERT INTO email_send_attempts (idempotency_key, message_id_header, account_id, payload)
      VALUES (gen_random_uuid(), 'h1', ${accountId}, '{}'::jsonb) RETURNING id`,
  );
  const minted = await mintTokensForSend(db, {
    sendAttemptId: attemptId,
    recipient: "ana@cliente.com",
    links: [],
    trackOpens: true,
    trackLinks: false,
    signal: sig(),
  });
  await backfillTokens(db, { sendAttemptId: attemptId, messageId, signal: sig() });
  const open = () => recordEvent(db, minted.openToken ?? "", "Mozilla/5.0", "open", sig());
  const rows = () => db.select().from(notifications);
  return { sender, dealOwner, dealId, threadId, messageId, open, rows };
}

describe("aviso de e-mail aberto", () => {
  it("avisa o dono do negocio, com contato e negocio", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      await w.open();
      const rows = await w.rows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        userId: w.dealOwner.id,
        type: "email_open",
        entityType: "deal",
        entityId: w.dealId,
        payload: {
          threadId: w.threadId,
          contactName: "Ana Cliente",
          dealTitle: "Clinica Sorriso",
        },
      });
    });
  });

  it("so a primeira abertura avisa, inclusive com aberturas ao mesmo tempo", async () => {
    await withTestDb(async (db) => {
      const w = await world(db);
      await Promise.all([w.open(), w.open(), w.open(), w.open()]);
      await w.open();
      expect(await w.rows()).toHaveLength(1);
      const events = await db.execute(sql`SELECT count(*)::int AS n FROM email_tracking_events`);
      expect((events.rows[0] as { n: number }).n).toBe(5);
    });
  });

  it("sem negocio avisa o dono da caixa", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, { withDeal: false });
      await w.open();
      const rows = await w.rows();
      expect(rows[0]).toMatchObject({
        userId: w.sender.id,
        entityType: "email_message",
        entityId: w.messageId,
      });
    });
  });

  it("dono do negocio inativo: avisa quem cuida da caixa, ainda apontando o negocio", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, { dealOwnerActive: false });
      await w.open();
      const rows = await w.rows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ userId: w.sender.id, entityType: "deal" });
    });
  });

  it("caixa de equipe sem negocio avisa quem enviou", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, { withDeal: false, teamMailbox: true });
      await w.open();
      expect((await w.rows())[0]).toMatchObject({ userId: w.sender.id });
    });
  });
});
