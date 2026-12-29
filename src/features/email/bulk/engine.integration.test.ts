import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { FakeStorageClient } from "@/features/files/storageFake";
import type { AuthUser } from "@/features/permissions/types";
import { ok } from "@/types/result";
import { PROVIDER_CAPABILITIES } from "../provider/capabilities";
import type { MailProvider, OutboundMessage, ProviderSendOutcome } from "../provider/types";
import { loadAudience } from "./audience";
import { type BulkEngineDeps, markSent } from "./claim";
import { runEmailBulkTick } from "./engine";
import { getBulkCampaign, listBulkCampaigns } from "./reads";
import { changeBulkState, createBulkCampaign } from "./store";
import { unsubscribeByToken } from "./unsubscribe";

const sig = () => AbortSignal.timeout(30_000);
const MONDAY_NOON = new Date("2026-03-09T15:00:00Z");
const settings = {
  intervalMinSeconds: 180,
  intervalMaxSeconds: 480,
  dailyLimit: 2,
  windowStartHour: 9,
  windowEndHour: 18,
};

function fakeProvider() {
  const sent: OutboundMessage[] = [];
  const script: ProviderSendOutcome[] = [];
  const provider: MailProvider = {
    kind: "imap",
    capabilities: PROVIDER_CAPABILITIES.imap,
    send: ({ message }: { message: OutboundMessage }) => {
      sent.push(message);
      return Promise.resolve(
        ok(
          script.shift() ?? {
            kind: "sent",
            providerMessageId: message.messageIdHeader,
            providerThreadId: message.messageIdHeader,
          },
        ),
      );
    },
  } as unknown as MailProvider;
  return { provider, sent, script };
}

async function seedPerson(
  db: Db,
  ownerId: string,
  name: string,
  email: string | null,
  level = "all",
) {
  const rows =
    await db.execute(sql`INSERT INTO persons (name, primary_email, owner_id, visibility_level)
    VALUES (${name}, ${email}, ${ownerId}, ${level}) RETURNING id`);
  return (rows.rows[0] as { id: string }).id;
}

async function world(db: Db, emails: (string | null)[]) {
  const karla = await seedUser(db, {});
  const other = await seedUser(db, {});
  const actor: AuthUser = { id: karla.id, type: "regular", isActive: true, groupIds: new Set() };
  const box = await db.execute(sql`INSERT INTO email_accounts (kind, email_address, provider,
      provider_base_url, provider_credentials_enc, status)
    VALUES ('team', 'karla@example.com', 'imap', 'imap.example.com', '\\x00'::bytea, 'connected')
    RETURNING id`);
  const accountId = (box.rows[0] as { id: string }).id;
  await db.execute(
    sql`INSERT INTO email_account_members (account_id, user_id) VALUES (${accountId}, ${karla.id})`,
  );
  const { pipeline, stages } = await seedPipelineWithStages(db, ["Novo"]);
  const stageId = stages[0]?.id ?? "";
  const addDeal = async (personId: string, ownerId = karla.id, level = "all") => {
    await db.execute(sql`INSERT INTO deals (title, pipeline_id, stage_id, person_id, owner_id, visibility_level)
      VALUES ('Negocio', ${pipeline.id}, ${stageId}, ${personId}, ${ownerId}, ${level})`);
  };
  for (const [i, email] of emails.entries())
    await addDeal(await seedPerson(db, karla.id, `Pessoa ${i}`, email));
  const template =
    await db.execute(sql`INSERT INTO email_templates (name, subject, body_html, owner_id)
    VALUES ('M', 'Oi {{person.name}}', '<p>Oi {{person.name}}</p>', ${karla.id}) RETURNING id`);
  const templateId = (template.rows[0] as { id: string }).id;
  const filter = { pipelineId: pipeline.id, stageId, ownerId: null, templateId };
  const fake = fakeProvider();
  let clock = MONDAY_NOON;
  const deps: BulkEngineDeps = {
    db,
    storage: new FakeStorageClient(),
    resolveProvider: () => Promise.resolve(ok(fake.provider)),
    now: () => clock,
    random: () => 0,
  };
  const create = async (name = "lote") => {
    const audience = await loadAudience(db, actor, filter, sig());
    const created = await createBulkCampaign(
      db,
      actor,
      { ...filter, accountId, name, settings, dealIds: audience.members.map((m) => m.dealId) },
      sig(),
    );
    if (!created.ok) throw created.error;
    await changeBulkState(
      db,
      { actorId: karla.id, campaignId: created.value.id, action: "start" },
      sig(),
    );
    return created.value.id;
  };
  const tickAt = async (at: Date) => {
    clock = at;
    await runEmailBulkTick(deps, sig());
  };
  const tick = async () => tickAt(new Date(clock.getTime() + 181_000));
  const detail = async (id: string) => {
    const found = await getBulkCampaign(db, actor, id, sig());
    if (!found.ok) throw found.error;
    return found.value;
  };
  return {
    karla,
    other,
    actor,
    accountId,
    filter,
    addDeal,
    fake,
    deps,
    create,
    tick,
    tickAt,
    detail,
  };
}

const many = (n: number) => Array.from({ length: n }, (_, i) => `p${i}@cliente.com`);

async function activityRows(db: Db) {
  const rows = await db.execute(sql`SELECT a.subject, t.key AS type, a.done, a.deal_id, a.person_id,
      a.assignee_id, a.owner_id, a.all_day, a.due_at = a.done_at AS same_instant,
      to_char(a.due_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') AS local
    FROM activities a JOIN activity_types t ON t.id = a.type_id ORDER BY a.due_at`);
  return rows.rows;
}

async function crashBeforeSettling(db: Db) {
  await db.execute(sql`DELETE FROM activities`);
  await db.execute(sql`UPDATE email_bulk_recipients SET status = 'sending', sent_at = NULL
    WHERE position = 0`);
}

describe("envio de e-mail em lotes", () => {
  it("mostra quem fica de fora e nao expoe contato que o perfil Padrao nao ve", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, ["a@cliente.com", null, "torto", "A@cliente.com"]);
      await w.addDeal(await seedPerson(db, w.other.id, "Oculta", "x@cliente.com", "owner"));
      await w.addDeal(
        await seedPerson(db, w.other.id, "Negocio oculto", "y@cliente.com"),
        w.other.id,
        "owner",
      );
      const audience = await loadAudience(db, w.actor, w.filter, sig());
      expect(audience.members.map((m) => m.email)).toEqual(["a@cliente.com"]);
      expect(audience.excluded).toEqual({
        noEmail: 2,
        invalid: 1,
        duplicate: 1,
        suppressed: 0,
        contacted: 0,
      });
    });
  });

  it("quem nao e membro da caixa nao cria, nao ve e nao controla o lote", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(1));
      const id = await w.create();
      const outsider: AuthUser = { ...w.actor, id: w.other.id };
      const members = await loadAudience(db, w.actor, w.filter, sig());
      const created = await createBulkCampaign(
        db,
        outsider,
        {
          ...w.filter,
          accountId: w.accountId,
          name: "x",
          settings,
          dealIds: members.members.map((m) => m.dealId),
        },
        sig(),
      );
      expect(created.ok).toBe(false);
      expect((await getBulkCampaign(db, outsider, id, sig())).ok).toBe(false);
      expect(await listBulkCampaigns(db, outsider.id, sig())).toEqual([]);
      const paused = await changeBulkState(
        db,
        { actorId: outsider.id, campaignId: id, action: "pause" },
        sig(),
      );
      expect(paused.ok).toBe(false);
    });
  });

  it("envia um por vez, respeita intervalo e limite da caixa somando os lotes e registra a conversa", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(3));
      const id = await w.create();
      await w.tickAt(MONDAY_NOON);
      await w.tickAt(new Date(MONDAY_NOON.getTime() + 60_000));
      expect(w.fake.sent).toHaveLength(1);
      expect(w.fake.sent[0]?.listUnsubscribeUrl).toContain("/descadastro/");
      expect(w.fake.sent[0]?.html).toContain("Descadastrar");
      expect(w.fake.sent[0]?.html).toContain("/t/open/");
      expect(w.fake.sent[0]?.subject).toBe("Oi Pessoa 0");
      await w.tick();
      await w.tick();
      expect(w.fake.sent).toHaveLength(2);
      expect((await w.detail(id)).pending).toBe(1);
      const messages = await db.execute(sql`SELECT m.id FROM email_messages m
        JOIN email_threads t ON t.id = m.thread_id
        WHERE t.person_id IS NOT NULL AND t.deal_id IS NOT NULL AND m.sent_by_user_id = ${w.karla.id}`);
      expect(messages.rows).toHaveLength(2);
      await w.tickAt(new Date("2026-03-10T15:00:00Z"));
      const done = await w.detail(id);
      expect(done).toMatchObject({ sent: 3, pending: 0, status: "completed" });
      expect(new Set(w.fake.sent.map((m) => m.to[0])).size).toBe(3);
    });
  });

  it("duas instancias ao mesmo tempo mandam um e-mail so", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(3));
      await w.create();
      const four = [0, 1, 2, 3];
      await Promise.all(four.map(() => db.execute(sql`SELECT pg_sleep(0.1)`)));
      await Promise.all(four.map(() => runEmailBulkTick(w.deps, sig())));
      expect(w.fake.sent).toHaveLength(1);
    });
  });

  it("envio interrompido vira resultado incerto e nao e repetido", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(2));
      const id = await w.create();
      await db.execute(sql`UPDATE email_bulk_recipients SET status = 'sending',
        claimed_at = ${MONDAY_NOON.toISOString()}::timestamptz,
        attempted_at = ${MONDAY_NOON.toISOString()}::timestamptz WHERE position = 0`);
      await w.tickAt(new Date(MONDAY_NOON.getTime() + 11 * 60_000));
      expect(w.fake.sent.map((m) => m.to[0])).toEqual(["p1@cliente.com"]);
      expect(await w.detail(id)).toMatchObject({ failed: 1, sent: 1 });
    });
  });

  it("queda de conexao nao reenvia e pausa apos 5 falhas seguidas", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(7));
      const id = await w.create();
      await db.execute(sql`UPDATE email_bulk_campaigns SET daily_limit = 100`);
      const error = new AppError(ERROR_IDS.IMAP_SEND_UNKNOWN, "x", {});
      for (let i = 0; i < 5; i++) w.fake.script.push({ kind: "unknown", error });
      for (let i = 0; i < 7; i++) await w.tick();
      expect(w.fake.sent).toHaveLength(5);
      expect(await w.detail(id)).toMatchObject({ status: "paused", failed: 5, pending: 2 });
    });
  });

  it("erro de login ou limite do provedor pausa na hora e deixa o contato na fila", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(2));
      const id = await w.create();
      w.fake.script.push({
        kind: "retry_later",
        notBefore: null,
        error: new AppError(ERROR_IDS.IMAP_SEND_UNKNOWN, "x", {}),
      });
      await w.tick();
      expect(await w.detail(id)).toMatchObject({ status: "paused", pending: 2, failed: 0 });
      const attempts = await db.execute(sql`SELECT 1 FROM email_send_attempts`);
      expect(attempts.rows).toHaveLength(0);
      w.fake.script.push({
        kind: "rejected",
        error: new AppError(ERROR_IDS.IMAP_SEND_REJECTED, "x", { smtpStatus: 535 }),
      });
      await changeBulkState(db, { actorId: w.karla.id, campaignId: id, action: "resume" }, sig());
      await w.tick();
      expect(await w.detail(id)).toMatchObject({ status: "paused", pending: 2 });
      expect((await w.detail(id)).lastNote).toContain("login");
    });
  });

  it("descadastrado nunca mais recebe e ja contatado sai do proximo lote", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(3));
      const id = await w.create();
      const token = await db.execute(
        sql`SELECT unsubscribe_token AS t FROM email_bulk_recipients WHERE position = 1`,
      );
      expect(await unsubscribeByToken(db, (token.rows[0] as { t: string }).t, sig())).toBe(true);
      expect(await unsubscribeByToken(db, "a".repeat(43), sig())).toBe(false);
      await w.tick();
      await w.tick();
      expect(w.fake.sent.map((m) => m.to[0])).toEqual(["p0@cliente.com", "p2@cliente.com"]);
      expect((await w.detail(id)).skipped).toBe(1);
      const next = await loadAudience(db, w.actor, w.filter, sig());
      expect(next.excluded).toMatchObject({ suppressed: 1, contacted: 2 });
      expect(next.members).toEqual([]);
    });
  });

  it("ignora quem ficaria com variavel sem valor e diz por que", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(2));
      const id = await w.create();
      await db.execute(sql`UPDATE email_bulk_campaigns SET body_html = '<p>{{org.name}}</p>'`);
      await w.tick();
      const found = await w.detail(id);
      expect(w.fake.sent).toHaveLength(0);
      expect(found).toMatchObject({ skipped: 2, status: "completed" });
      expect(found.recipients[0]?.error).toBe("Variável sem valor: Nome da organização");
    });
  });

  it("devolucao recebida tira o endereco dos proximos lotes", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(1));
      await w.create();
      await w.tick();
      const thread = await db.execute(sql`INSERT INTO email_threads (provider_thread_id, account_id)
        VALUES ('dsn', ${w.accountId}) RETURNING id`);
      await db.execute(sql`INSERT INTO email_messages (thread_id, account_id, provider_message_id,
          direction, from_email, body_text, created_at)
        VALUES (${(thread.rows[0] as { id: string }).id}, ${w.accountId}, 'dsn-1', 'inbound',
          'mailer-daemon@mx.zoho.com', 'p0@cliente.com 550 5.1.1 user unknown',
          ${MONDAY_NOON.toISOString()}::timestamptz)`);
      await w.tick();
      const rows = await db.execute(sql`SELECT email, reason FROM email_bulk_suppressions`);
      expect(rows.rows).toEqual([{ email: "p0@cliente.com", reason: "bounce" }]);
    });
  });

  it("cada envio vira uma atividade de e-mail concluida do dono do negocio, sem lembrete nem aviso", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(1));
      await db.execute(sql`UPDATE deals SET owner_id = ${w.other.id}`);
      await w.create();
      await w.tickAt(MONDAY_NOON);
      const recipient = await db.execute(sql`SELECT deal_id, person_id FROM email_bulk_recipients`);
      expect(await activityRows(db)).toEqual([
        {
          subject: 'E-mail "Oi Pessoa 0" enviado',
          type: "email",
          done: true,
          ...recipient.rows[0],
          assignee_id: w.other.id,
          owner_id: w.karla.id,
          all_day: false,
          same_instant: true,
          local: "2026-03-09 12:00",
        },
      ]);
      const deal = await db.execute(sql`SELECT last_activity_at IS NOT NULL AS last,
        next_activity_at FROM deals`);
      expect(deal.rows[0]).toEqual({ last: true, next_activity_at: null });
      expect((await db.execute(sql`SELECT 1 FROM notifications`)).rows).toHaveLength(0);
    });
  });

  it("dono do negocio inativo deixa a atividade com quem criou o lote", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(1));
      await db.execute(sql`UPDATE deals SET owner_id = ${w.other.id}`);
      await db.execute(sql`UPDATE users SET is_active = false WHERE id = ${w.other.id}`);
      await w.create();
      await w.tick();
      expect(await activityRows(db)).toMatchObject([{ assignee_id: w.karla.id }]);
    });
  });

  it("falha, pulado e resultado incerto nao viram atividade", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(3));
      const id = await w.create();
      await db.execute(sql`UPDATE email_bulk_campaigns SET daily_limit = 100`);
      await db.execute(sql`INSERT INTO email_bulk_suppressions (email, reason)
        VALUES ('p0@cliente.com', 'unsubscribe')`);
      const error = new AppError(ERROR_IDS.IMAP_SEND_UNKNOWN, "x", {});
      w.fake.script.push({ kind: "rejected", error }, { kind: "unknown", error });
      for (let i = 0; i < 3; i++) await w.tick();
      expect(await w.detail(id)).toMatchObject({ skipped: 1, failed: 2, sent: 0 });
      expect(await activityRows(db)).toEqual([]);
    });
  });

  it("envio recuperado apos interrupcao ganha uma atividade so, com a hora do envio", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(1));
      const id = await w.create();
      await w.tickAt(MONDAY_NOON);
      await crashBeforeSettling(db);
      await w.tickAt(new Date(MONDAY_NOON.getTime() + 11 * 60_000));
      await w.tick();
      expect(w.fake.sent).toHaveLength(1);
      expect(await w.detail(id)).toMatchObject({ sent: 1, failed: 0 });
      expect(await activityRows(db)).toMatchObject([
        { subject: 'E-mail "Oi Pessoa 0" enviado', local: "2026-03-09 12:00" },
      ]);
    });
  });

  it("registrar o mesmo envio de novo nao duplica a atividade", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(1));
      await w.create();
      await w.tick();
      const rows = await db.execute(sql`SELECT id FROM email_bulk_recipients`);
      const recipient = { id: (rows.rows[0] as { id: string }).id, accountId: w.accountId };
      await Promise.all([1, 2].map(() => markSent(db, recipient, null, MONDAY_NOON)));
      expect(await activityRows(db)).toHaveLength(1);
    });
  });

  it("erro ao criar a atividade nao reenvia nem marca o e-mail como falho", async () => {
    await withTestDb(async (db) => {
      const w = await world(db, many(2));
      const id = await w.create();
      await db.execute(sql`CREATE FUNCTION recusa_atividade() RETURNS trigger LANGUAGE plpgsql
        AS 'BEGIN RAISE EXCEPTION ''recusada''; END'`);
      await db.execute(sql`CREATE TRIGGER recusa_atividade BEFORE INSERT ON activities
        FOR EACH ROW EXECUTE FUNCTION recusa_atividade()`);
      await w.tick();
      await crashBeforeSettling(db);
      await w.tickAt(new Date(MONDAY_NOON.getTime() + 30 * 60_000));
      expect(w.fake.sent.map((m) => m.to[0])).toEqual(["p0@cliente.com", "p1@cliente.com"]);
      expect(await w.detail(id)).toMatchObject({ sent: 2, failed: 0, status: "completed" });
      expect(await activityRows(db)).toEqual([]);
    });
  });
});
