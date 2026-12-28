import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import type { VisibilityLevel } from "@/constants/visibility";
import type { Db } from "@/db/client";
import type { EmailBulkExcluded } from "@/db/schema/emailBulk";
import { toVisibleDeal } from "@/features/deals/dealAuth";
import { canSee } from "@/features/permissions/canSee";
import type { AuthUser } from "@/features/permissions/types";
import { toVisiblePerson } from "../linking";

export interface AudienceMember {
  dealId: string;
  personId: string;
  email: string;
  name: string;
  dealTitle: string;
}

export interface Audience {
  members: AudienceMember[];
  excluded: EmailBulkExcluded;
}

export interface AudienceFilter {
  pipelineId: string;
  stageId: string;
  ownerId: string | null;
  templateId: string;
}

interface AudienceRow {
  deal_id: string;
  deal_title: string;
  deal_owner: string;
  deal_level: VisibilityLevel;
  deal_group: string | null;
  deal_users: string[];
  pipeline_group: string | null;
  person_id: string | null;
  person_name: string | null;
  person_owner: string | null;
  person_level: VisibilityLevel | null;
  person_group: string | null;
  person_users: string[] | null;
  primary_email: string | null;
  emails: { value?: string }[] | null;
}

const emailSchema = z.email();

export function normalizeBulkEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : null;
}

export function textList(values: string[]): SQL {
  return sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );
}

function seesDeal(actor: AuthUser, row: AudienceRow): boolean {
  return canSee(
    actor,
    toVisibleDeal(
      {
        ownerId: row.deal_owner,
        visibilityLevel: row.deal_level,
        visibilityGroupId: row.deal_group,
        visibleToUserIds: row.deal_users,
      },
      row.pipeline_group,
    ),
  );
}

function seesPerson(actor: AuthUser, row: AudienceRow): boolean {
  if (row.person_id === null || row.person_level === null) return false;
  return canSee(
    actor,
    toVisiblePerson({
      ownerId: row.person_owner,
      visibilityLevel: row.person_level,
      visibilityGroupId: row.person_group,
      visibleToUserIds: row.person_users ?? [],
    }),
  );
}

function rawEmail(row: AudienceRow): string {
  const primary = row.primary_email?.trim() ?? "";
  if (primary !== "") return primary;
  return (row.emails ?? []).map((e) => e.value?.trim() ?? "").find((v) => v !== "") ?? "";
}

export async function visiblePersonIds(
  db: Db,
  actor: AuthUser,
  personIds: string[],
  signal: AbortSignal,
): Promise<Set<string>> {
  if (personIds.length === 0) return new Set();
  const rows = await db.execute(sql`SELECT id, owner_id AS "ownerId",
      visibility_level AS "visibilityLevel", visibility_group_id AS "visibilityGroupId",
      visible_to_user_ids AS "visibleToUserIds"
    FROM persons WHERE deleted_at IS NULL AND id IN (${textList(personIds)})`);
  signal.throwIfAborted();
  const people = rows.rows as unknown as (Parameters<typeof toVisiblePerson>[0] & { id: string })[];
  return new Set(
    people.filter((person) => canSee(actor, toVisiblePerson(person))).map((person) => person.id),
  );
}

export async function suppressedEmails(
  db: Db,
  emails: string[],
  signal: AbortSignal,
): Promise<Set<string>> {
  if (emails.length === 0) return new Set();
  const rows = await db.execute(
    sql`SELECT email FROM email_bulk_suppressions WHERE email IN (${textList(emails)})`,
  );
  signal.throwIfAborted();
  return new Set((rows.rows as { email: string }[]).map((r) => r.email));
}

async function contactedEmails(
  db: Db,
  templateId: string,
  emails: string[],
  signal: AbortSignal,
): Promise<Set<string>> {
  if (emails.length === 0) return new Set();
  const rows = await db.execute(sql`SELECT DISTINCT r.email FROM email_bulk_recipients r
    JOIN email_bulk_campaigns c ON c.id = r.campaign_id
    WHERE c.template_id = ${templateId}::uuid AND r.email IN (${textList(emails)})
      AND (r.status IN ('sent', 'sending') OR r.delivery_uncertain
        OR (r.status = 'pending' AND c.status IN ('draft', 'sending', 'paused')))`);
  signal.throwIfAborted();
  return new Set((rows.rows as { email: string }[]).map((r) => r.email));
}

function collectCandidates(actor: AuthUser, rows: AudienceRow[]) {
  const excluded = { noEmail: 0, invalid: 0, duplicate: 0, suppressed: 0, contacted: 0 };
  const candidates = new Map<string, AudienceMember>();
  for (const row of rows) {
    if (!seesDeal(actor, row)) continue;
    const raw = seesPerson(actor, row) ? rawEmail(row) : "";
    if (raw === "" || row.person_id === null) {
      excluded.noEmail += 1;
      continue;
    }
    const email = normalizeBulkEmail(raw);
    if (email === null) excluded.invalid += 1;
    else if (candidates.has(email)) excluded.duplicate += 1;
    else
      candidates.set(email, {
        dealId: row.deal_id,
        dealTitle: row.deal_title,
        personId: row.person_id,
        name: row.person_name ?? email,
        email,
      });
  }
  return { candidates, excluded };
}

export async function loadAudience(
  db: Db,
  actor: AuthUser,
  filter: AudienceFilter,
  signal: AbortSignal,
): Promise<Audience> {
  const owner = filter.ownerId === null ? sql`` : sql`AND d.owner_id = ${filter.ownerId}::uuid`;
  const found = await db.execute(sql`SELECT d.id AS deal_id, d.title AS deal_title,
      d.owner_id AS deal_owner, d.visibility_level AS deal_level,
      d.visibility_group_id AS deal_group, d.visible_to_user_ids AS deal_users,
      p.visibility_group_id AS pipeline_group, pe.id AS person_id, pe.name AS person_name,
      pe.owner_id AS person_owner, pe.visibility_level AS person_level,
      pe.visibility_group_id AS person_group, pe.visible_to_user_ids AS person_users,
      pe.primary_email, pe.emails
    FROM deals d JOIN pipelines p ON p.id = d.pipeline_id
    LEFT JOIN persons pe ON pe.id = d.person_id AND pe.deleted_at IS NULL
    WHERE d.pipeline_id = ${filter.pipelineId}::uuid AND d.stage_id = ${filter.stageId}::uuid
      AND d.status = 'open' AND d.deleted_at IS NULL AND d.archived_at IS NULL
      AND p.is_archived = false ${owner}
    ORDER BY d.board_position, d.created_at, d.id`);
  signal.throwIfAborted();
  const { candidates, excluded } = collectCandidates(actor, found.rows as unknown as AudienceRow[]);
  const emails = [...candidates.keys()];
  const suppressed = await suppressedEmails(db, emails, signal);
  const contacted = await contactedEmails(db, filter.templateId, emails, signal);
  const members: AudienceMember[] = [];
  for (const member of candidates.values()) {
    if (suppressed.has(member.email)) excluded.suppressed += 1;
    else if (contacted.has(member.email)) excluded.contacted += 1;
    else members.push(member);
  }
  return { members, excluded };
}
