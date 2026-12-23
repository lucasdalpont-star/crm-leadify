"use server";

import { ERROR_IDS } from "@/constants/errorIds";
import { db } from "@/db/client";
import { guardCsrf } from "@/features/identity/actions/shared";
import { SIG } from "@/features/identity/actions/sig";
import { can } from "@/features/permissions/can";
import { permDenied } from "@/features/permissions/denial";
import { createContext } from "@/server/trpc/context";
import { type ClientError, clientErr } from "@/types/actionResult";
import { type BulkActivityFailure, bulkCreateActivities } from "./bulkCreate";
import { runActivityCreatedEffects } from "./createdEffects";
import { type BulkCreateActivitiesInput, bulkCreateActivitiesInput } from "./schemas";

export type BulkCreateActivitiesResult =
  | { ok: true; created: number; failures: BulkActivityFailure[] }
  | { ok: false; error: ClientError };

export async function bulkCreateActivitiesAction(
  input: BulkCreateActivitiesInput,
  csrfToken: string | null = null,
): Promise<BulkCreateActivitiesResult> {
  const csrfOk = await guardCsrf(csrfToken);
  if (!csrfOk.ok) return { ok: false, error: { id: ERROR_IDS.AUTH_CSRF } };

  const { actor } = await createContext();
  if (actor === null) return { ok: false, error: { id: ERROR_IDS.AUTH_SESSION_DEAD } };

  if (!can(actor, "activity.create")) {
    return clientErr(permDenied(actor, "activity.create"));
  }

  const parsed = bulkCreateActivitiesInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: { id: ERROR_IDS.ACTIVITY_BULK_INPUT_INVALID } };
  }

  const outcome = await bulkCreateActivities(db, actor, parsed.data, SIG);
  for (const activity of outcome.created) {
    await runActivityCreatedEffects(activity, actor.id);
  }
  return { ok: true, created: outcome.created.length, failures: outcome.failures };
}
