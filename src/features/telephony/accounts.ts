import { randomBytes } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { env } from "@/config/env";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { telephonyAccounts } from "@/db/schema/telephony";
import { decryptToken, encryptToken } from "@/features/email/crypto";
import { err, ok, type Result } from "@/types/result";
import { fetchExtension, fetchProfile, removeWebhook, saveWebhook } from "./api4comClient";
import { TELEPHONY_WEBHOOK_PATH, WEBHOOK_SECRET_BYTES } from "./constants";
import { tokenInput } from "./schemas";

export interface TelephonyAccountStatus {
  name: string;
  email: string;
  extension: string;
  tokenInvalid: boolean;
}

export async function findAccount(db: Db, userId: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const [row] = await db
    .select()
    .from(telephonyAccounts)
    .where(eq(telephonyAccounts.userId, userId));
  signal.throwIfAborted();
  return row ?? null;
}

export async function getAccountStatus(
  db: Db,
  userId: string,
  signal: AbortSignal,
): Promise<TelephonyAccountStatus | null> {
  const account = await findAccount(db, userId, signal);
  if (account === null) return null;
  return {
    name: account.apiName,
    email: account.apiEmail,
    extension: account.extension,
    tokenInvalid: account.tokenInvalidAt !== null,
  };
}

async function usedByAnotherUser(
  db: Db,
  userId: string,
  apiUserId: string,
  signal: AbortSignal,
): Promise<boolean> {
  signal.throwIfAborted();
  const rows = await db
    .select({ userId: telephonyAccounts.userId })
    .from(telephonyAccounts)
    .where(and(eq(telephonyAccounts.apiUserId, apiUserId), ne(telephonyAccounts.userId, userId)));
  signal.throwIfAborted();
  return rows.length > 0;
}

export async function connectAccount(
  db: Db,
  userId: string,
  rawToken: string,
  signal: AbortSignal,
): Promise<Result<true, AppError>> {
  const token = tokenInput.safeParse(rawToken);
  if (!token.success)
    return err(new AppError(ERROR_IDS.TEL_TOKEN_MALFORMED, "malformed api4com token"));
  const profile = await fetchProfile(token.data, signal);
  if (!profile.ok) return profile;
  if (await usedByAnotherUser(db, userId, profile.value.uuid, signal))
    return err(new AppError(ERROR_IDS.TEL_ACCOUNT_IN_USE, "api4com user already connected"));
  const extension = await fetchExtension(token.data, signal);
  if (!extension.ok) return extension;
  const current = await findAccount(db, userId, signal);
  const webhookSecret =
    current?.webhookSecret ?? randomBytes(WEBHOOK_SECRET_BYTES).toString("base64url");
  const url = `${env.BASE_URL.replace(/\/+$/, "")}${TELEPHONY_WEBHOOK_PATH}/${userId}/${webhookSecret}`;
  const integration = await saveWebhook(token.data, url, signal);
  if (!integration.ok) return integration;
  const values = {
    tokenEnc: encryptToken(token.data),
    apiUserId: profile.value.uuid,
    apiName: profile.value.name,
    apiEmail: profile.value.email,
    extension: extension.value,
    integrationId: integration.value,
    webhookSecret,
    tokenInvalidAt: null,
    updatedAt: new Date(),
  };
  signal.throwIfAborted();
  await db
    .insert(telephonyAccounts)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: telephonyAccounts.userId, set: values });
  return ok(true);
}

export async function disconnectAccount(
  db: Db,
  userId: string,
  signal: AbortSignal,
): Promise<Result<true, AppError>> {
  const account = await findAccount(db, userId, signal);
  if (account === null) return ok(true);
  const token = decryptToken(account.tokenEnc);
  if (token.ok) await removeWebhook(token.value, account.integrationId, signal);
  signal.throwIfAborted();
  await db.delete(telephonyAccounts).where(eq(telephonyAccounts.userId, userId));
  return ok(true);
}
