import { eq, sql } from "drizzle-orm";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { createDeal } from "@/features/deals/dealActions";
import { canSeeLinkedDeal, canSeeLinkedPerson } from "@/features/email/emailVisibility";
import { flagDenied } from "@/features/permissions/denial";
import type { PermSetUser } from "@/features/permissions/effective";
import { err, ok, type Result } from "@/types/result";
import { accountIdOfConversation, whatsAppAccountNotFound } from "./access";
import { publishWhatsAppConversationUpdated } from "./events";
import { createPersonFromWhatsApp, dealTitleFor, findPersonByPhone } from "./linking";

const DEAL_CREATE_FLAG = "deal.create";

interface ConversationFacts {
  person_id: string | null;
  deal_id: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  is_group: boolean;
}

async function loadFacts(
  db: Db,
  conversationId: string,
  signal: AbortSignal,
): Promise<ConversationFacts | null> {
  const rows = await db.execute(sql`SELECT person_id, deal_id, contact_name, contact_phone, is_group
    FROM whatsapp_conversations WHERE id = ${conversationId}::uuid`);
  signal.throwIfAborted();
  return (rows.rows[0] as unknown as ConversationFacts | undefined) ?? null;
}

async function setLinks(
  db: Db,
  args: { conversationId: string; actorId: string; personId?: string; dealId?: string },
  signal: AbortSignal,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE whatsapp_conversations SET
        person_id = COALESCE(${args.personId ?? null}::uuid, person_id),
        deal_id = COALESCE(${args.dealId ?? null}::uuid, deal_id), updated_at = now()
      WHERE id = ${args.conversationId}::uuid`);
    await publishWhatsAppConversationUpdated(tx, args.conversationId, args.actorId, signal);
  });
  signal.throwIfAborted();
}

type Actor = PermSetUser;

async function requireMemberConversation(
  db: Db,
  actor: Actor,
  conversationId: string,
  signal: AbortSignal,
): Promise<Result<ConversationFacts, AppError>> {
  const accountId = await accountIdOfConversation(
    db,
    { actorId: actor.id, conversationId },
    signal,
  );
  const facts = accountId === null ? null : await loadFacts(db, conversationId, signal);
  return facts === null ? err(whatsAppAccountNotFound({ conversationId })) : ok(facts);
}

export async function linkWhatsAppPerson(
  db: Db,
  actor: Actor,
  args: { conversationId: string; personId: string },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const facts = await requireMemberConversation(db, actor, args.conversationId, signal);
  if (!facts.ok) return facts;
  if (!(await canSeeLinkedPerson(db, actor, args.personId, signal)))
    return err(new AppError(ERROR_IDS.CONTACT_NOT_FOUND, "person not found", {}));
  await setLinks(db, { ...args, actorId: actor.id }, signal);
  return ok(undefined);
}

export async function linkWhatsAppDeal(
  db: Db,
  actor: Actor,
  args: { conversationId: string; dealId: string },
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const facts = await requireMemberConversation(db, actor, args.conversationId, signal);
  if (!facts.ok) return facts;
  if (!(await canSeeLinkedDeal(db, actor, args.dealId, signal)))
    return err(new AppError(ERROR_IDS.DEAL_NOT_FOUND, "deal not found", {}));
  const dealPerson = await db.execute(
    sql`SELECT person_id FROM deals WHERE id = ${args.dealId}::uuid`,
  );
  signal.throwIfAborted();
  const personId = (dealPerson.rows[0] as { person_id: string | null } | undefined)?.person_id;
  await setLinks(
    db,
    {
      conversationId: args.conversationId,
      actorId: actor.id,
      dealId: args.dealId,
      personId: facts.value.person_id === null ? (personId ?? undefined) : undefined,
    },
    signal,
  );
  return ok(undefined);
}

async function dealSession(db: Db, actor: Actor, signal: AbortSignal) {
  const flags: Record<string, boolean> = {};
  for (const f of actor.flags) flags[f] = true;
  const [row] = await db
    .select({ primaryGroup: users.primaryVisibilityGroupId })
    .from(users)
    .where(eq(users.id, actor.id));
  signal.throwIfAborted();
  return {
    userId: actor.id,
    isAdmin: actor.type === "admin",
    isActive: actor.isActive,
    sessionLive: true,
    visibilityGroupIds: Array.from(actor.groupIds),
    managedUserIds: Array.from(actor.managedUserIds ?? []),
    primaryVisibilityGroupId: row?.primaryGroup ?? null,
    flags,
  };
}

export async function createDealFromConversation(
  db: Db,
  actor: Actor,
  args: { conversationId: string; pipelineId: string; stageId: string; title?: string },
  signal: AbortSignal,
): Promise<Result<{ dealId: string }, AppError>> {
  const facts = await requireMemberConversation(db, actor, args.conversationId, signal);
  if (!facts.ok) return facts;
  if (facts.value.deal_id !== null)
    return err(new AppError(ERROR_IDS.WA_INPUT_INVALID, "conversation already has a deal", {}));
  if (actor.type !== "admin" && !actor.flags.has(DEAL_CREATE_FLAG))
    return err(flagDenied(DEAL_CREATE_FLAG));
  const phone = facts.value.contact_phone;
  let personId = facts.value.person_id;
  if (personId === null && phone !== null && !facts.value.is_group) {
    const found = await findPersonByPhone(db, phone, signal);
    personId = (
      found ??
      (await createPersonFromWhatsApp(
        db,
        { name: facts.value.contact_name, phone, ownerId: actor.id },
        signal,
      ))
    ).id;
  }
  const session = await dealSession(db, actor, signal);
  const created = await createDeal(
    db,
    session,
    {
      title: args.title ?? dealTitleFor(facts.value.contact_name, phone),
      pipelineId: args.pipelineId,
      stageId: args.stageId,
      personId,
      sourceChannel: "inbound",
    },
    signal,
  );
  if (!created.ok) return created;
  await setLinks(
    db,
    {
      conversationId: args.conversationId,
      actorId: actor.id,
      dealId: created.value.id,
      personId: personId ?? undefined,
    },
    signal,
  );
  return ok({ dealId: created.value.id });
}
