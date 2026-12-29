import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { activities } from "@/db/schema/activities";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { TELEPHONY_TIMEZONE } from "./constants";

export interface AnsweredCall {
  userId: string;
  typeId: string;
  dealId: string | null;
  personId: string | null;
  note: string;
  minutes: number;
  startedAt: Date;
  endedAt: Date;
}

function dueByEndOfDayOf(instant: Date) {
  return sql`${activities.dueAt} < ((((${instant.toISOString()}::timestamptz AT TIME ZONE ${TELEPHONY_TIMEZONE})::date + 1)::timestamp) AT TIME ZONE ${TELEPHONY_TIMEZONE})`;
}

export async function completeScheduledCall(
  tx: DbOrTx,
  call: AnsweredCall,
  signal: AbortSignal,
): Promise<string | null> {
  const { dealId, personId } = call;
  if (dealId === null && personId === null) return null;
  const [planned] = await tx
    .select({
      id: activities.id,
      note: activities.note,
      durationMinutes: activities.durationMinutes,
    })
    .from(activities)
    .where(
      and(
        eq(activities.typeId, call.typeId),
        eq(activities.assigneeId, call.userId),
        eq(activities.done, false),
        isNull(activities.deletedAt),
        dealId === null ? eq(activities.personId, personId ?? "") : eq(activities.dealId, dealId),
        dueByEndOfDayOf(call.startedAt),
        lte(activities.createdAt, call.startedAt),
      ),
    )
    .orderBy(asc(activities.dueAt), asc(activities.createdAt))
    .limit(1)
    .for("update");
  signal.throwIfAborted();
  if (planned === undefined) return null;
  await tx
    .update(activities)
    .set({
      done: true,
      doneAt: call.endedAt,
      note: `${planned.note ?? ""}${call.note}`,
      durationMinutes: planned.durationMinutes ?? call.minutes,
    })
    .where(eq(activities.id, planned.id));
  signal.throwIfAborted();
  return planned.id;
}
