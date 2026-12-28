import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { AppError, ERROR_IDS, type ErrorId } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { persons } from "@/db/schema/persons";
import { telephonyAccounts, telephonyCalls } from "@/db/schema/telephony";
import { decryptToken } from "@/features/email/crypto";
import { can } from "@/features/permissions/can";
import { permDenied } from "@/features/permissions/denial";
import type { PermSetUser } from "@/features/permissions/effective";
import { assertReferenceVisible } from "@/features/permissions/referenceCheck";
import { err, ok, type Result } from "@/types/result";
import { findAccount } from "./accounts";
import { fetchExtension, placeCall } from "./api4comClient";
import { CALL_IN_PROGRESS_WINDOW_MS } from "./constants";
import { toDialNumber } from "./phone";
import type { StartCallInput } from "./schemas";

const UNCERTAIN: ReadonlySet<ErrorId> = new Set<ErrorId>([
  ERROR_IDS.TEL_NO_RESPONSE,
  ERROR_IDS.TEL_UNAVAILABLE,
  ERROR_IDS.TEL_REQUEST_FAILED,
]);

async function assertCanReach(
  db: Db,
  actor: PermSetUser,
  input: StartCallInput,
  signal: AbortSignal,
): Promise<Result<string, AppError>> {
  const session = {
    userId: actor.id,
    isActive: actor.isActive,
    sessionLive: true,
    isAdmin: actor.type === "admin",
    visibilityGroupIds: Array.from(actor.groupIds),
    managedUserIds: Array.from(actor.managedUserIds ?? []),
  };
  if (input.dealId !== null) {
    const deal = await assertReferenceVisible(
      db,
      session,
      { kind: "deal", id: input.dealId },
      signal,
    );
    if (!deal.ok) return deal;
  }
  const person = await assertReferenceVisible(
    db,
    session,
    { kind: "person", id: input.personId },
    signal,
  );
  if (!person.ok) return person;
  const [row] = await db
    .select({ phones: persons.phones })
    .from(persons)
    .where(and(eq(persons.id, input.personId), isNull(persons.deletedAt)));
  signal.throwIfAborted();
  const onContact = row?.phones.some((p) => p.value === input.phone) === true;
  const number = onContact ? toDialNumber(input.phone) : null;
  return number === null
    ? err(new AppError(ERROR_IDS.TEL_NUMBER_INVALID, "number cannot be dialed"))
    : ok(number);
}

async function reserveCall(
  db: Db,
  userId: string,
  input: StartCallInput,
  number: string,
  signal: AbortSignal,
): Promise<Result<string, AppError>> {
  signal.throwIfAborted();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`telephony:${userId}`}))`);
    const inFlight = await tx
      .select({ id: telephonyCalls.id })
      .from(telephonyCalls)
      .where(
        and(
          eq(telephonyCalls.userId, userId),
          eq(telephonyCalls.status, "requested"),
          gt(telephonyCalls.createdAt, new Date(Date.now() - CALL_IN_PROGRESS_WINDOW_MS)),
        ),
      );
    signal.throwIfAborted();
    if (inFlight.length > 0)
      return err(new AppError(ERROR_IDS.TEL_CALL_IN_PROGRESS, "a call is already being placed"));
    const [row] = await tx
      .insert(telephonyCalls)
      .values({ userId, personId: input.personId, dealId: input.dealId, number })
      .returning({ id: telephonyCalls.id });
    return row === undefined
      ? err(new AppError(ERROR_IDS.DB_INSERT_FAILED, "call insert returned no rows"))
      : ok(row.id);
  });
}

async function settleCall(
  db: Db,
  callId: string,
  set: { status: "placed" | "unconfirmed" | "failed"; externalCallId?: string },
): Promise<void> {
  await db
    .update(telephonyCalls)
    .set(set)
    .where(and(eq(telephonyCalls.id, callId), eq(telephonyCalls.status, "requested")));
}

async function reactToFailure(
  db: Db,
  userId: string,
  token: string,
  error: AppError,
  signal: AbortSignal,
): Promise<void> {
  if (error.id === ERROR_IDS.TEL_TOKEN_INVALID) {
    await db
      .update(telephonyAccounts)
      .set({ tokenInvalidAt: new Date() })
      .where(eq(telephonyAccounts.userId, userId));
  }
  if (error.id === ERROR_IDS.TEL_EXTENSION_NOT_FOUND) {
    const extension = await fetchExtension(token, signal);
    if (extension.ok)
      await db
        .update(telephonyAccounts)
        .set({ extension: extension.value })
        .where(eq(telephonyAccounts.userId, userId));
  }
}

export async function startCall(
  db: Db,
  actor: PermSetUser,
  input: StartCallInput,
  signal: AbortSignal,
): Promise<Result<true, AppError>> {
  if (!can(actor, "activity.create")) return err(permDenied(actor, "activity.create"));
  const account = await findAccount(db, actor.id, signal);
  if (account === null) return err(new AppError(ERROR_IDS.TEL_NOT_CONNECTED, "no api4com account"));
  const number = await assertCanReach(db, actor, input, signal);
  if (!number.ok) return number;
  const token = decryptToken(account.tokenEnc);
  if (!token.ok)
    return err(new AppError(ERROR_IDS.TEL_TOKEN_INVALID, "stored token cannot be read"));
  const call = await reserveCall(db, actor.id, input, number.value, signal);
  if (!call.ok) return call;
  const placed = await placeCall(
    token.value,
    { extension: account.extension, called: number.value, callRef: call.value },
    signal,
  );
  if (!placed.ok) {
    await settleCall(db, call.value, {
      status: UNCERTAIN.has(placed.error.id) ? "unconfirmed" : "failed",
    });
    await reactToFailure(db, actor.id, token.value, placed.error, signal);
    return placed;
  }
  await settleCall(db, call.value, { status: "placed", externalCallId: placed.value });
  return ok(true);
}
