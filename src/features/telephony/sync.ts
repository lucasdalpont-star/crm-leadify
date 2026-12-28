import { and, eq, isNull } from "drizzle-orm";
import { type AppError, ERROR_IDS } from "@/constants/errorIds";
import type { Db } from "@/db/client";
import { users } from "@/db/schema/identity";
import { telephonyAccounts } from "@/db/schema/telephony";
import { decryptToken } from "@/features/email/crypto";
import { ok, type Result } from "@/types/result";
import { listCalls } from "./api4comClient";
import {
  CALL_SYNC_FIRST_LOOKBACK_MS,
  CALL_SYNC_MAX_PAGES,
  CALL_SYNC_OVERLAP_MS,
} from "./constants";
import { importCall } from "./importCall";
import { hasEnded, ownCall } from "./listedCalls";
import { type ListedCall, listedCall } from "./schemas";

type Account = typeof telephonyAccounts.$inferSelect;

function windowStart(account: Account, lastSuccess: number | undefined, now: number): Date {
  const reach =
    lastSuccess === undefined
      ? now - CALL_SYNC_FIRST_LOOKBACK_MS
      : lastSuccess - CALL_SYNC_OVERLAP_MS;
  return new Date(Math.max(account.createdAt.getTime(), reach));
}

async function fetchSince(
  token: string,
  since: Date,
  signal: AbortSignal,
): Promise<Result<ListedCall[], AppError>> {
  const calls: ListedCall[] = [];
  for (let page = 1; page <= CALL_SYNC_MAX_PAGES; page += 1) {
    const r = await listCalls(token, { since, page }, signal);
    if (!r.ok) return r;
    const parsed = r.value.data.flatMap((raw) => {
      const item = listedCall.safeParse(raw);
      return item.success ? [item.data] : [];
    });
    if (parsed.length < r.value.data.length)
      console.warn("[telephony/sync] unreadable calls:", r.value.data.length - parsed.length);
    calls.push(...parsed.filter((c) => c.started_at >= since));
    const olderPage = parsed.length > 0 && parsed.every((c) => c.started_at < since);
    if (r.value.meta.nextPage == null || olderPage) return ok(calls);
  }
  console.warn("[telephony/sync] page limit reached, oldest calls were left out");
  return ok(calls);
}

async function syncAccount(
  db: Db,
  account: Account,
  since: Date,
  signal: AbortSignal,
): Promise<boolean> {
  const token = decryptToken(account.tokenEnc);
  if (!token.ok) {
    console.warn("[telephony/sync] stored token cannot be read", account.userId);
    return false;
  }
  const calls = await fetchSince(token.value, since, signal);
  if (!calls.ok) {
    console.warn("[telephony/sync] listing failed", calls.error.id, account.userId);
    if (calls.error.id === ERROR_IDS.TEL_TOKEN_INVALID)
      await db
        .update(telephonyAccounts)
        .set({ tokenInvalidAt: new Date() })
        .where(eq(telephonyAccounts.userId, account.userId));
    return false;
  }
  const ordered = [...calls.value].sort((a, b) => a.started_at.getTime() - b.started_at.getTime());
  let complete = true;
  for (const call of ordered) {
    const own = ownCall(call, account);
    if (own === null || !hasEnded(call)) continue;
    try {
      await importCall(db, account.userId, call, own, signal);
    } catch (e) {
      signal.throwIfAborted();
      complete = false;
      console.error("[telephony/sync] import failed:", e instanceof Error ? e.name : "unknown");
    }
  }
  return complete;
}

export async function syncTelephonyCalls(
  db: Db,
  lastSuccess: Map<string, number>,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const rows = await db
    .select({ account: telephonyAccounts })
    .from(telephonyAccounts)
    .innerJoin(users, eq(users.id, telephonyAccounts.userId))
    .where(and(eq(users.isActive, true), isNull(telephonyAccounts.tokenInvalidAt)));
  for (const { account } of rows) {
    signal.throwIfAborted();
    const startedAt = Date.now();
    const since = windowStart(account, lastSuccess.get(account.userId), startedAt);
    if (await syncAccount(db, account, since, signal)) lastSuccess.set(account.userId, startedAt);
  }
}
