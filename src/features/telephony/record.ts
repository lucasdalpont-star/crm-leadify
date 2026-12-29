import { eq, sql } from "drizzle-orm";
import { activities } from "@/db/schema/activities";
import { activityTypes } from "@/db/schema/activityTypes";
import { recomputeDealActivityDates } from "@/features/activities/nextActivity";
import { sanitizeAuthorHtml } from "@/features/email/sanitizeHtml";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { type CallDirection, callMinutes, callNote, callSubject } from "./callActivity";
import { completeScheduledCall } from "./completeScheduled";
import { CALL_ACTIVITY_TYPE_KEY } from "./constants";
import { liveDeal, livePerson } from "./match";

export interface FinishedCall {
  userId: string;
  dealId: string | null;
  personId: string | null;
  number: string;
  direction: CallDirection;
  duration: number;
  hangupCause: string;
  recordUrl: string | null | undefined;
  startedAt: Date;
  endedAt: Date;
}

export async function lockUserCalls(tx: DbOrTx, userId: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`telephony:${userId}`}))`);
}

async function recomputeActivityDeal(
  tx: DbOrTx,
  activityId: string,
  signal: AbortSignal,
): Promise<void> {
  const [row] = await tx
    .select({ dealId: activities.dealId })
    .from(activities)
    .where(eq(activities.id, activityId));
  if (row?.dealId != null) await recomputeDealActivityDates(tx, row.dealId, signal);
}

export async function writeCallActivity(
  tx: DbOrTx,
  call: FinishedCall,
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
  const note = sanitizeAuthorHtml(callNote(call));
  if (call.duration > 0) {
    const plannedId = await completeScheduledCall(
      tx,
      {
        ...call,
        typeId: type.id,
        dealId,
        personId: person?.id ?? null,
        note,
        minutes: callMinutes(call.duration),
      },
      signal,
    );
    if (plannedId !== null) {
      await recomputeActivityDeal(tx, plannedId, signal);
      return plannedId;
    }
  }
  const [row] = await tx
    .insert(activities)
    .values({
      typeId: type.id,
      subject: callSubject({
        who: person?.name ?? call.number,
        direction: call.direction,
        duration: call.duration,
        hangupCause: call.hangupCause,
      }),
      dueAt: call.startedAt,
      durationMinutes: callMinutes(call.duration),
      ownerId: call.userId,
      assigneeId: call.userId,
      dealId,
      personId: person?.id ?? null,
      orgId: person?.orgId ?? null,
      note,
      done: true,
      doneAt: call.endedAt,
    })
    .returning({ id: activities.id });
  if (dealId !== null) await recomputeDealActivityDates(tx, dealId, signal);
  return row?.id ?? null;
}
