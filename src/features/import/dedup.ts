import { and, inArray, isNull, sql } from "drizzle-orm";
import { deals, leads, organizations, persons } from "@/db/schema";
import { derivePrimaryEmail } from "@/features/contacts/primaryEmail";
import { canSee } from "@/features/permissions/canSee";
import type { AuthUser } from "@/features/permissions/types";
import { findPersonByPhone } from "@/features/whatsapp/linking";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import type { ContactPoint } from "@/types/contactPoint";

export type DedupResult =
  | { outcome: "none" }
  | { outcome: "one"; candidateId: string }
  | { outcome: "ambiguous"; count: number };

export async function findCandidates(
  db: DbOrTx,
  actor: AuthUser,
  target: "person" | "organization",
  mapped: Record<string, unknown>,
  signal: AbortSignal,
): Promise<DedupResult> {
  signal.throwIfAborted();

  if (target === "person") return findPersonCandidates(db, actor, mapped, signal);

  const name = (mapped.name as string | undefined)?.trim();
  if (name === undefined || name === "") return { outcome: "none" };
  const rows = await db
    .select()
    .from(organizations)
    .where(
      sql`lower(${organizations.name}) = lower(${name}) and ${organizations.deletedAt} is null`,
    );
  const visible = rows.filter((r) =>
    canSee(actor, {
      kind: "organization",
      ownerId: r.ownerId,
      visibilityLevel: r.visibilityLevel,
      visibilityGroupId: r.visibilityGroupId,
      visibleToUserIds: r.visibleToUserIds,
    }),
  );
  return resolve(visible.map((r) => r.id));
}

export async function findPersonByName(
  db: DbOrTx,
  actor: AuthUser,
  name: string,
  signal: AbortSignal,
): Promise<DedupResult> {
  signal.throwIfAborted();
  const trimmed = name.trim();
  if (trimmed === "") return { outcome: "none" };
  const rows = await db
    .select()
    .from(persons)
    .where(sql`lower(${persons.name}) = lower(${trimmed}) and ${persons.deletedAt} is null`);
  const visible = rows.filter((r) =>
    canSee(actor, {
      kind: "person",
      ownerId: r.ownerId,
      visibilityLevel: r.visibilityLevel,
      visibilityGroupId: r.visibilityGroupId,
      visibleToUserIds: r.visibleToUserIds,
    }),
  );
  return resolve(visible.map((r) => r.id));
}

function resolve(ids: string[]): DedupResult {
  const first = ids[0];
  if (ids.length === 1 && first !== undefined) return { outcome: "one", candidateId: first };
  if (ids.length === 0) return { outcome: "none" };
  return { outcome: "ambiguous", count: ids.length };
}

function visiblePersonIds(actor: AuthUser, rows: (typeof persons.$inferSelect)[]): string[] {
  return rows
    .filter((r) =>
      canSee(actor, {
        kind: "person",
        ownerId: r.ownerId,
        visibilityLevel: r.visibilityLevel,
        visibilityGroupId: r.visibilityGroupId,
        visibleToUserIds: r.visibleToUserIds,
      }),
    )
    .map((r) => r.id);
}

async function findPersonByEmail(
  db: DbOrTx,
  actor: AuthUser,
  contacts: ContactPoint[],
): Promise<DedupResult> {
  const email = derivePrimaryEmail(contacts);
  if (email === null) return { outcome: "none" };
  const rows = await db
    .select()
    .from(persons)
    .where(sql`${persons.primaryEmail} = ${email} and ${persons.deletedAt} is null`);
  return resolve(visiblePersonIds(actor, rows));
}

async function findPersonByPhones(
  db: DbOrTx,
  actor: AuthUser,
  contacts: ContactPoint[],
  name: string,
  signal: AbortSignal,
): Promise<DedupResult> {
  const wanted = name.trim().toLowerCase();
  if (wanted === "") return { outcome: "none" };
  const found = new Set<string>();
  for (const contact of contacts) {
    const hit = await findPersonByPhone(db, contact.value, signal);
    if (hit !== null && hit.name.trim().toLowerCase() === wanted) found.add(hit.id);
  }
  if (found.size === 0) return { outcome: "none" };
  const rows = await db
    .select()
    .from(persons)
    .where(and(inArray(persons.id, [...found]), isNull(persons.deletedAt)));
  return resolve(visiblePersonIds(actor, rows));
}

async function findPersonCandidates(
  db: DbOrTx,
  actor: AuthUser,
  mapped: Record<string, unknown>,
  signal: AbortSignal,
): Promise<DedupResult> {
  const byEmail = await findPersonByEmail(
    db,
    actor,
    (mapped.emails as ContactPoint[] | undefined) ?? [],
  );
  if (byEmail.outcome !== "none") return byEmail;
  const name = typeof mapped.name === "string" ? mapped.name : "";
  const phones = (mapped.phones as ContactPoint[] | undefined) ?? [];
  return findPersonByPhones(db, actor, phones, name, signal);
}

export type PipelineRecordTarget = "deal" | "lead";

export interface RecordKey {
  title: string;
  orgName: string | null;
}

export function recordKeyOf(mapped: {
  primary: Record<string, unknown>;
  organization?: Record<string, unknown>;
}): RecordKey | null {
  const title = typeof mapped.primary.title === "string" ? mapped.primary.title.trim() : "";
  if (title === "") return null;
  const org = mapped.organization?.name;
  const orgName = typeof org === "string" && org.trim() !== "" ? org.trim() : null;
  return { title, orgName };
}

export async function findDuplicateRecord(
  db: DbOrTx,
  actor: AuthUser,
  target: PipelineRecordTarget,
  key: RecordKey,
  signal: AbortSignal,
): Promise<string | null> {
  signal.throwIfAborted();
  let orgId: string | null = null;
  if (key.orgName !== null) {
    const org = await findCandidates(db, actor, "organization", { name: key.orgName }, signal);
    if (org.outcome !== "one") return null;
    orgId = org.candidateId;
  }
  const table = target === "deal" ? deals : leads;
  const orgMatch = orgId === null ? isNull(table.orgId) : sql`${table.orgId} = ${orgId}`;
  const [hit] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(sql`lower(${table.title}) = lower(${key.title})`, orgMatch, isNull(table.deletedAt)))
    .limit(1);
  return hit?.id ?? null;
}
