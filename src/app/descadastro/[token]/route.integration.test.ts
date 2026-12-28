import { sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { makeTestDb, type TestDb } from "@/test/db";
import { GET, POST } from "./route";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  get db() {
    return holder.db;
  },
}));

const TOKEN = "a".repeat(43);
const request = {} as NextRequest;
const context = (token: string) => ({ params: Promise.resolve({ token }) });
let handle: TestDb;

const suppressedCount = async (): Promise<number> => {
  const rows = await handle.db.execute(sql`SELECT 1 FROM email_bulk_suppressions`);
  return rows.rows.length;
};

beforeAll(async () => {
  handle = await makeTestDb();
  holder.db = handle.db;
  await handle.db.execute(sql`WITH u AS (
      INSERT INTO users (email, name) VALUES ('k@example.com', 'K') RETURNING id
    ), a AS (
      INSERT INTO email_accounts (kind, email_address, provider, provider_base_url,
        provider_credentials_enc, status)
      VALUES ('team', 'team@example.com', 'imap', 'imap.example.com', '\\x00'::bytea, 'connected')
      RETURNING id
    ), c AS (
      INSERT INTO email_bulk_campaigns (account_id, created_by_user_id, name, template_id, subject,
        body_html, interval_min_seconds, interval_max_seconds, daily_limit, window_start_hour,
        window_end_hour, excluded)
      SELECT a.id, u.id, 'l', gen_random_uuid(), 's', 'b', 180, 480, 30, 9, 18, '{}'::jsonb
      FROM a, u RETURNING id
    )
    INSERT INTO email_bulk_recipients (campaign_id, position, person_id, deal_id, email, name,
      unsubscribe_token)
    SELECT c.id, 0, gen_random_uuid(), gen_random_uuid(), 'lead@cliente.com', 'Lead', ${TOKEN}
    FROM c`);
});

afterAll(async () => {
  await handle.close();
});

it("abrir o link so mostra a confirmacao e nao descadastra", async () => {
  const response = await GET(request, context(TOKEN));
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('<form method="post">');
  expect(await suppressedCount()).toBe(0);
});

it("recusa token desconhecido", async () => {
  expect((await GET(request, context("b".repeat(43)))).status).toBe(404);
  expect((await POST(request, context("curto"))).status).toBe(404);
  expect(await suppressedCount()).toBe(0);
});

it("confirmar descadastra o endereco", async () => {
  expect((await POST(request, context(TOKEN))).status).toBe(200);
  expect(await suppressedCount()).toBe(1);
});
