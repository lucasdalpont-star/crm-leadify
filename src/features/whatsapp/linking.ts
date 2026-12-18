import { and, desc, eq, sql } from "drizzle-orm";
import { BOARD_EVENT, dealMovedChannel } from "@/constants/boardChannels";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { VisibilityLevel } from "@/constants/visibility";
import {
  WHATSAPP_DEAL_SOURCE_CHANNEL,
  WHATSAPP_DEAL_TITLE_PREFIX,
  WHATSAPP_PERSON_PHONE_LABEL,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import {
  deals,
  persons,
  pipelines,
  settings,
  stages,
  users,
  visibilityGroupMembers,
} from "@/db/schema";
import { splitName } from "@/features/contacts/personName";
import { midpoint } from "@/features/deals/boardPosition";
import { enqueueDealSearchRefresh } from "@/features/intercom/dealSearch/enqueue";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { publishBoardEvent } from "@/server/realtime/events";
import { err, ok, type Result } from "@/types/result";
import { publishWhatsAppConversationUpdated } from "./events";
import { formatPhoneE164, phoneKey, phoneMatchTail } from "./phone";

interface PersonHit {
  id: string;
  name: string;
}

interface PersonRow {
  id: string;
  name: string;
  phones: { value: string }[];
}

export async function findPersonByPhone(
  db: DbOrTx,
  phone: string,
  signal: AbortSignal,
): Promise<PersonHit | null> {
  const tail = phoneMatchTail(phone);
  const key = phoneKey(phone);
  if (tail === null || key === null) return null;
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT p.id, p.name, p.phones FROM persons p
    WHERE p.deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(p.phones) e
      WHERE right(regexp_replace(coalesce(e->>'value', ''), '\\D', '', 'g'), 8) = ${tail}
        OR right(regexp_replace(coalesce(e->>'value', ''), '\\D', '', 'g'), 9) LIKE ${`_${tail}`}
    )
    ORDER BY p.created_at, p.id LIMIT 50`);
  signal.throwIfAborted();
  const hit = (rows.rows as unknown as PersonRow[]).find((row) =>
    row.phones.some((p) => phoneKey(p.value) === key),
  );
  return hit === undefined ? null : { id: hit.id, name: hit.name };
}

async function defaultVisibility(
  db: DbOrTx,
  ownerId: string,
  entity: "person" | "deal",
  signal: AbortSignal,
): Promise<{ level: VisibilityLevel; groupId: string | null }> {
  const [cfg] = await db.select().from(settings).where(eq(settings.id, true));
  signal.throwIfAborted();
  const raw =
    entity === "person" ? cfg?.defaultVisibilityLevels.person : cfg?.defaultVisibilityLevels.deal;
  const level = (raw ?? "owner") as VisibilityLevel;
  if (level !== "group") return { level, groupId: null };
  const [owner] = await db
    .select({ primary: users.primaryVisibilityGroupId })
    .from(users)
    .where(eq(users.id, ownerId));
  let groupId = owner?.primary ?? null;
  if (groupId === null) {
    const [member] = await db
      .select({ groupId: visibilityGroupMembers.groupId })
      .from(visibilityGroupMembers)
      .where(eq(visibilityGroupMembers.userId, ownerId))
      .limit(1);
    groupId = member?.groupId ?? null;
  }
  signal.throwIfAborted();
  return groupId === null ? { level: "owner", groupId: null } : { level: "group", groupId };
}

export async function createPersonFromWhatsApp(
  db: DbOrTx,
  args: { name: string | null; phone: string; ownerId: string },
  signal: AbortSignal,
): Promise<PersonHit> {
  const name = args.name ?? formatPhoneE164(args.phone);
  const vis = await defaultVisibility(db, args.ownerId, "person", signal);
  const split = splitName(name);
  const [row] = await db
    .insert(persons)
    .values({
      name,
      firstName: split.firstName,
      lastName: split.lastName,
      phones: [
        { label: WHATSAPP_PERSON_PHONE_LABEL, value: formatPhoneE164(args.phone), primary: true },
      ],
      ownerId: args.ownerId,
      visibilityLevel: vis.level,
      visibilityGroupId: vis.groupId,
    })
    .returning({ id: persons.id, name: persons.name });
  if (row === undefined)
    throw new AppError(ERROR_IDS.DB_INSERT_FAILED, "whatsapp person insert returned no rows");
  signal.throwIfAborted();
  return row;
}

export async function createDealFromWhatsApp(
  db: Db,
  args: {
    title: string;
    personId: string;
    pipelineId: string;
    stageId: string;
    ownerId: string;
  },
  signal: AbortSignal,
): Promise<Result<string, AppError>> {
  const [stage] = await db
    .select({ id: stages.id })
    .from(stages)
    .innerJoin(pipelines, eq(pipelines.id, stages.pipelineId))
    .where(
      and(
        eq(stages.id, args.stageId),
        eq(stages.pipelineId, args.pipelineId),
        eq(pipelines.isArchived, false),
      ),
    );
  signal.throwIfAborted();
  if (stage === undefined)
    return err(
      new AppError(ERROR_IDS.DEAL_STAGE_MISMATCH, "stage does not belong to an active pipeline", {
        stageId: args.stageId,
      }),
    );
  const vis = await defaultVisibility(db, args.ownerId, "deal", signal);
  const dealId = await db.transaction(async (tx) => {
    const [bottom] = await tx
      .select({ pos: deals.boardPosition })
      .from(deals)
      .where(and(eq(deals.stageId, args.stageId), sql`deleted_at is null`))
      .orderBy(desc(deals.boardPosition))
      .limit(1);
    const [row] = await tx
      .insert(deals)
      .values({
        title: args.title,
        status: "open",
        pipelineId: args.pipelineId,
        stageId: args.stageId,
        boardPosition: midpoint(bottom?.pos ?? null, null),
        personId: args.personId,
        ownerId: args.ownerId,
        sourceChannel: WHATSAPP_DEAL_SOURCE_CHANNEL,
        visibilityLevel: vis.level,
        visibilityGroupId: vis.groupId,
      })
      .returning({ id: deals.id, stageId: deals.stageId, boardPosition: deals.boardPosition });
    if (row === undefined)
      throw new AppError(ERROR_IDS.DB_INSERT_FAILED, "whatsapp deal insert returned no rows");
    await enqueueDealSearchRefresh(tx, [row.id], signal);
    await publishBoardEvent(
      tx,
      {
        channel: dealMovedChannel(args.pipelineId),
        type: BOARD_EVENT.dealCreated,
        actorId: args.ownerId,
        data: { dealId: row.id, toStageId: row.stageId, boardPosition: row.boardPosition },
      },
      signal,
    );
    return row.id;
  });
  return ok(dealId);
}

interface AutoLinkRow {
  person_id: string | null;
  deal_id: string | null;
  contact_phone: string | null;
  contact_name: string | null;
  is_group: boolean;
  default_pipeline_id: string | null;
  default_stage_id: string | null;
  default_owner_user_id: string | null;
  connected_by_user_id: string | null;
  members: string[];
}

export function dealTitleFor(name: string | null, phone: string | null): string {
  const label = name ?? (phone === null ? "" : formatPhoneE164(phone));
  return `${WHATSAPP_DEAL_TITLE_PREFIX}${label}`.trim();
}

export async function autoLinkConversation(
  db: Db,
  conversationId: string,
  signal: AbortSignal,
): Promise<void> {
  await db.transaction(async (tx) => {
    const locked = await tx.execute(sql`SELECT c.person_id, c.deal_id,
        c.contact_phone, c.contact_name, c.is_group, a.default_pipeline_id, a.default_stage_id,
        a.default_owner_user_id, a.connected_by_user_id,
        ARRAY(SELECT m.user_id FROM whatsapp_account_members m WHERE m.account_id = a.id) AS members
      FROM whatsapp_conversations c JOIN whatsapp_accounts a ON a.id = c.account_id
      WHERE c.id = ${conversationId}::uuid FOR UPDATE OF c`);
    signal.throwIfAborted();
    const row = locked.rows[0] as unknown as AutoLinkRow | undefined;
    if (row === undefined || row.is_group || row.contact_phone === null) return;
    const ownerId = row.default_owner_user_id ?? row.connected_by_user_id ?? row.members[0] ?? null;
    let personId = row.person_id;
    let personName = row.contact_name;
    if (personId === null) {
      const found = await findPersonByPhone(tx, row.contact_phone, signal);
      if (found !== null) {
        personId = found.id;
        personName = found.name;
      } else if (ownerId !== null) {
        const created = await createPersonFromWhatsApp(
          tx,
          { name: row.contact_name, phone: row.contact_phone, ownerId },
          signal,
        );
        personId = created.id;
        personName = created.name;
      }
    }
    let dealId = row.deal_id;
    if (
      dealId === null &&
      personId !== null &&
      ownerId !== null &&
      row.default_pipeline_id !== null &&
      row.default_stage_id !== null
    ) {
      const created = await createDealFromWhatsApp(
        tx,
        {
          title: dealTitleFor(personName, row.contact_phone),
          personId,
          pipelineId: row.default_pipeline_id,
          stageId: row.default_stage_id,
          ownerId,
        },
        signal,
      );
      if (created.ok) dealId = created.value;
    }
    await tx.execute(sql`UPDATE whatsapp_conversations
      SET person_id = ${personId}::uuid, deal_id = ${dealId}::uuid, updated_at = now()
      WHERE id = ${conversationId}::uuid`);
    await publishWhatsAppConversationUpdated(tx, conversationId, null, signal);
  });
}

export async function adoptWhatsAppName(
  db: DbOrTx,
  conversationId: string,
  name: string,
  signal: AbortSignal,
): Promise<void> {
  const clean = name.trim();
  if (clean === "") return;
  const rows = await db.execute(sql`SELECT person_id, deal_id, contact_phone
    FROM whatsapp_conversations WHERE id = ${conversationId}::uuid`);
  signal.throwIfAborted();
  const row = rows.rows[0] as
    | { person_id: string | null; deal_id: string | null; contact_phone: string | null }
    | undefined;
  if (row === undefined || row.contact_phone === null) return;
  const placeholder = formatPhoneE164(row.contact_phone);
  if (row.person_id !== null) {
    const split = splitName(clean);
    await db.execute(sql`UPDATE persons SET name = ${clean}, first_name = ${split.firstName},
        last_name = ${split.lastName}, updated_at = now()
      WHERE id = ${row.person_id}::uuid AND deleted_at IS NULL AND name = ${placeholder}`);
    signal.throwIfAborted();
  }
  if (row.deal_id !== null) {
    await db.execute(sql`UPDATE deals SET title = ${dealTitleFor(clean, row.contact_phone)},
        updated_at = now()
      WHERE id = ${row.deal_id}::uuid AND title = ${dealTitleFor(null, row.contact_phone)}`);
    signal.throwIfAborted();
  }
}
