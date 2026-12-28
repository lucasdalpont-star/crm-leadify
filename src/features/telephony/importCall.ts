import { and, between, eq, isNull, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { telephonyCalls } from "@/db/schema/telephony";
import { samePhone } from "@/features/whatsapp/phone";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { CALL_SYNC_MATCH_WINDOW_MS } from "./constants";
import type { OwnCall } from "./listedCalls";
import { matchByNumber } from "./match";
import { lockUserCalls, writeCallActivity } from "./record";
import type { ListedCall } from "./schemas";

type CallRow = typeof telephonyCalls.$inferSelect;

async function findByReference(tx: DbOrTx, userId: string, call: ListedCall) {
  const mine = eq(telephonyCalls.userId, userId);
  const [known] = await tx
    .select()
    .from(telephonyCalls)
    .where(and(mine, eq(telephonyCalls.externalCallId, call.id)))
    .limit(1);
  if (known !== undefined || call.metadata.callRef === undefined) return known;
  const [referenced] = await tx
    .select()
    .from(telephonyCalls)
    .where(and(mine, eq(telephonyCalls.id, call.metadata.callRef)));
  return referenced;
}

async function findByNumberAndTime(tx: DbOrTx, userId: string, call: ListedCall, own: OwnCall) {
  if (call.metadata.callRef !== undefined || own.direction !== "outbound") return undefined;
  const at = call.started_at.getTime();
  const rows = await tx
    .select()
    .from(telephonyCalls)
    .where(
      and(
        eq(telephonyCalls.userId, userId),
        isNull(telephonyCalls.externalCallId),
        ne(telephonyCalls.status, "failed"),
        between(
          telephonyCalls.createdAt,
          new Date(at - CALL_SYNC_MATCH_WINDOW_MS),
          new Date(at + CALL_SYNC_MATCH_WINDOW_MS),
        ),
      ),
    )
    .orderBy(telephonyCalls.createdAt);
  return rows.find((row) => samePhone(row.number, own.number));
}

async function newRow(
  tx: DbOrTx,
  userId: string,
  call: ListedCall,
  own: OwnCall,
  signal: AbortSignal,
): Promise<CallRow | undefined> {
  const match = await matchByNumber(tx, own.number, signal);
  const [row] = await tx
    .insert(telephonyCalls)
    .values({
      userId,
      ...match,
      number: own.number,
      externalCallId: call.id,
      status: "placed",
      createdAt: call.started_at,
    })
    .returning();
  return row;
}

export async function importCall(
  db: Db,
  userId: string,
  call: ListedCall,
  own: OwnCall,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  await db.transaction(async (tx) => {
    await lockUserCalls(tx, userId);
    const row =
      (await findByReference(tx, userId, call)) ??
      (await findByNumberAndTime(tx, userId, call, own)) ??
      (await newRow(tx, userId, call, own, signal));
    signal.throwIfAborted();
    if (row === undefined) return;
    const pending = row.finishedAt === null && row.status !== "failed";
    const endedAt = call.ended_at ?? call.started_at;
    const activityId = pending
      ? await writeCallActivity(
          tx,
          {
            ...row,
            direction: own.direction,
            duration: call.duration,
            hangupCause: call.hangup_cause,
            recordUrl: call.record_url,
            startedAt: call.started_at,
            endedAt,
          },
          signal,
        )
      : row.activityId;
    await tx
      .update(telephonyCalls)
      .set({
        externalCallId: row.externalCallId ?? call.id,
        ...(pending ? { status: "finished" as const, finishedAt: endedAt, activityId } : {}),
      })
      .where(eq(telephonyCalls.id, row.id));
  });
}
