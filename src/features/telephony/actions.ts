"use server";

import { ERROR_IDS } from "@/constants/errorIds";
import { db } from "@/db/client";
import { guardCsrf } from "@/features/identity/actions/shared";
import type { PermSetUser } from "@/features/permissions/effective";
import { guardWrite } from "@/server/guardWrite";
import { createContext } from "@/server/trpc/context";
import { type ActionResult, clientErr } from "@/types/actionResult";
import { connectAccount, disconnectAccount } from "./accounts";
import { startCall } from "./calls";
import { CALL_ACTION_TIMEOUT_MS } from "./constants";
import { type StartCallInput, startCallInput } from "./schemas";

async function session(
  csrfToken: string | null,
): Promise<{ ok: true; actor: PermSetUser } | { ok: false; error: { id: string } }> {
  const csrf = await guardCsrf(csrfToken);
  if (!csrf.ok) return { ok: false, error: { id: ERROR_IDS.AUTH_CSRF } };
  const { actor } = await createContext();
  return actor === null
    ? { ok: false, error: { id: ERROR_IDS.AUTH_SESSION_DEAD } }
    : { ok: true, actor };
}

export async function connectTelephonyAction(
  input: { token: string },
  csrfToken: string | null,
): Promise<ActionResult<true>> {
  const s = await session(csrfToken);
  if (!s.ok) return s;
  const signal = AbortSignal.timeout(CALL_ACTION_TIMEOUT_MS);
  const r = await guardWrite("connectTelephonyAction", s.actor.id, () =>
    connectAccount(db, s.actor.id, String(input.token), signal),
  );
  return r.ok ? r : clientErr(r.error);
}

export async function disconnectTelephonyAction(
  csrfToken: string | null,
): Promise<ActionResult<true>> {
  const s = await session(csrfToken);
  if (!s.ok) return s;
  const signal = AbortSignal.timeout(CALL_ACTION_TIMEOUT_MS);
  const r = await guardWrite("disconnectTelephonyAction", s.actor.id, () =>
    disconnectAccount(db, s.actor.id, signal),
  );
  return r.ok ? r : clientErr(r.error);
}

export async function startCallAction(
  input: StartCallInput,
  csrfToken: string | null,
): Promise<ActionResult<true>> {
  const s = await session(csrfToken);
  if (!s.ok) return s;
  const parsed = startCallInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: { id: ERROR_IDS.TEL_NUMBER_INVALID } };
  const signal = AbortSignal.timeout(CALL_ACTION_TIMEOUT_MS);
  const r = await guardWrite("startCallAction", s.actor.id, () =>
    startCall(db, s.actor, parsed.data, signal),
  );
  return r.ok ? r : clientErr(r.error);
}
