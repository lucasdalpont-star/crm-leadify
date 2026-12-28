import { and, eq, isNotNull, ne } from "drizzle-orm";
import type { Db } from "@/db/client";
import { telephonyCalls } from "@/db/schema/telephony";
import type { DbOrTx } from "@/server/realtime/channelVersions";
import { lockUserCalls, writeCallActivity } from "./record";
import { hangupPayload } from "./schemas";

async function recordedElsewhere(
  tx: DbOrTx,
  call: typeof telephonyCalls.$inferSelect,
  externalCallId: string,
): Promise<boolean> {
  const rows = await tx
    .select({ id: telephonyCalls.id })
    .from(telephonyCalls)
    .where(
      and(
        eq(telephonyCalls.userId, call.userId),
        eq(telephonyCalls.externalCallId, externalCallId),
        ne(telephonyCalls.id, call.id),
        isNotNull(telephonyCalls.finishedAt),
      ),
    );
  return rows.length > 0;
}

export async function recordHangup(
  db: Db,
  userId: string,
  body: unknown,
  signal: AbortSignal,
): Promise<void> {
  const parsed = hangupPayload.safeParse(body);
  if (!parsed.success) return;
  const payload = parsed.data;
  signal.throwIfAborted();
  await db.transaction(async (tx) => {
    await lockUserCalls(tx, userId);
    const [call] = await tx
      .select()
      .from(telephonyCalls)
      .where(
        and(eq(telephonyCalls.id, payload.metadata.callRef), eq(telephonyCalls.userId, userId)),
      )
      .for("update");
    signal.throwIfAborted();
    if (call === undefined || call.status === "failed" || call.finishedAt !== null) return;
    const externalCallId = call.externalCallId ?? payload.id ?? null;
    const endedAt = new Date();
    const activityId =
      externalCallId !== null && (await recordedElsewhere(tx, call, externalCallId))
        ? null
        : await writeCallActivity(
            tx,
            {
              ...call,
              direction: "outbound",
              duration: payload.duration,
              hangupCause: payload.hangupCause,
              recordUrl: payload.recordUrl,
              startedAt: call.createdAt,
              endedAt,
            },
            signal,
          );
    await tx
      .update(telephonyCalls)
      .set({ status: "finished", finishedAt: endedAt, activityId, externalCallId })
      .where(eq(telephonyCalls.id, call.id));
  });
}
