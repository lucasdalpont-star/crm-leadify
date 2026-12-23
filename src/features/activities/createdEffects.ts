import { db } from "@/db/client";
import type { Activity } from "@/db/schema";
import { SIG } from "@/features/identity/actions/sig";
import { captureServerError } from "@/features/observability/server";
import { notifyOnActivityCreated } from "./notifyHelpers";
import { scheduleReminder } from "./reminders";

export async function runActivityCreatedEffects(
  activity: Activity,
  actorId: string,
): Promise<void> {
  try {
    await scheduleReminder(activity.id, activity.dueAt, SIG());
  } catch (e) {
    console.error("runActivityCreatedEffects: reminder scheduling failed", e);
    captureServerError(actorId, e, { action: "createActivity.scheduleReminder" });
  }
  await notifyOnActivityCreated(db, { activity, actorId, signal: SIG() });
}
