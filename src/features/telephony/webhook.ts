import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities } from "@/db/schema/activities";
import { activityTypes } from "@/db/schema/activityTypes";
import { deals } from "@/db/schema/deals";
import { persons } from "@/db/schema/persons";
import { telephonyCalls } from "@/db/schema/telephony";
import { recomputeDealActivityDates } from "@/features/activities/nextActivity";
import { sanitizeAuthorHtml } from "@/features/email/sanitizeHtml";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { callMinutes, callNote } from "./callActivity";
import { CALL_ACTIVITY_TYPE_KEY } from "./constants";
import { type HangupPayload, hangupPayload } from "./schemas";

async function liveDeal(tx: DbOrTx, dealId: string | null): Promise<string | null> {
  if (dealId === null) return null;
  const [row] = await tx
    .select({ id: deals.id })
    .from(deals)
    .where(and(eq(deals.id, dealId), isNull(deals.deletedAt), isNull(deals.archivedAt)));
  return row?.id ?? null;
}

async function livePerson(tx: DbOrTx, personId: string | null) {
  if (personId === null) return null;
  const [row] = await tx
    .select({ id: persons.id, name: persons.name, orgId: persons.orgId })
    .from(persons)
    .where(and(eq(persons.id, personId), isNull(persons.deletedAt)));
  return row ?? null;
}

async function writeActivity(
  tx: DbOrTx,
  call: typeof telephonyCalls.$inferSelect,
  payload: HangupPayload,
  signal: AbortSignal,
): Promise<string | null> {
  const [type] = await tx
    .select({ id: activityTypes.id })
    .from(activityTypes)
    .where(eq(activityTypes.key, CALL_ACTIVITY_TYPE_KEY));
  if (type === undefined) return null;
  const dealId = await liveDeal(tx, call.dealId);
  const person = await livePerson(tx, call.personId);
  signal.throwIfAborted();
  const [row] = await tx
    .insert(activities)
    .values({
      typeId: type.id,
      subject: person === null ? `Ligação para ${call.number}` : `Ligação para ${person.name}`,
      dueAt: call.createdAt,
      durationMinutes: callMinutes(payload.duration),
      ownerId: call.userId,
      assigneeId: call.userId,
      dealId,
      personId: person?.id ?? null,
      orgId: person?.orgId ?? null,
      note: sanitizeAuthorHtml(
        callNote({
          number: call.number,
          duration: payload.duration,
          hangupCause: payload.hangupCause,
          recordUrl: payload.recordUrl,
        }),
      ),
      done: true,
      doneAt: new Date(),
    })
    .returning({ id: activities.id });
  if (dealId !== null) await recomputeDealActivityDates(tx, dealId, signal);
  return row?.id ?? null;
}

export async function recordHangup(
  db: Db,
  userId: string,
  body: unknown,
  signal: AbortSignal,
): Promise<void> {
  const parsed = hangupPayload.safeParse(body);
  if (!parsed.success) return;
  signal.throwIfAborted();
  await db.transaction(async (tx) => {
    const [call] = await tx
      .select()
      .from(telephonyCalls)
      .where(
        and(eq(telephonyCalls.id, parsed.data.metadata.callRef), eq(telephonyCalls.userId, userId)),
      )
      .for("update");
    signal.throwIfAborted();
    if (call === undefined || call.status === "failed" || call.finishedAt !== null) return;
    const activityId = await writeActivity(tx, call, parsed.data, signal);
    await tx
      .update(telephonyCalls)
      .set({ status: "finished", finishedAt: new Date(), activityId })
      .where(eq(telephonyCalls.id, call.id));
  });
}
