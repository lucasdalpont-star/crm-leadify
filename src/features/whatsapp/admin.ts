import { randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { type AppError, ERROR_IDS } from "@/constants/errorIds";
import { WHATSAPP_SECRET_BYTES } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { encryptToken } from "@/features/email/crypto";
import type { MediaStorageClient } from "@/features/files/storage";
import type { PermSetUser } from "@/features/permissions/effective";
import { err, ok, type Result } from "@/types/result";
import { requireManage, whatsAppInputInvalid } from "./access";
import { type AdminAccountRecord, getAdminAccount, publicAdminAccount } from "./adminReads";
import { publishWhatsAppAccountUpdated } from "./events";
import type { EvolutionClient, QrResult } from "./evolutionClient";
import { forgetQr, latestQr, rememberQr } from "./qrCache";
import type {
  WhatsAppAccountDefaults,
  WhatsAppAccountStatusResult,
  WhatsAppCreatedAccount,
  WhatsAppQr,
} from "./types";

export interface AdminDeps {
  db: Db;
  evo: EvolutionClient;
  instancePrefix: string;
  webhookUrlFor: (accountId: string, secret: string) => string;
}

const INSTANCE_ID_LENGTH = 12;
const MEDIA_DELETE_CHUNK = 10;

const NOT_FOUND_STATUS = 404;

function isAlreadyGone(error: AppError): boolean {
  return (
    error.id === ERROR_IDS.WA_EVOLUTION_HTTP_FAILED && error.context?.status === NOT_FOUND_STATUS
  );
}

function toQr(qr: QrResult | null): WhatsAppQr | null {
  return qr === null ? null : { base64: qr.base64, pairingCode: qr.pairingCode };
}

async function validateDefaults(
  db: Db,
  defaults: WhatsAppAccountDefaults,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  if ((defaults.defaultPipelineId === null) !== (defaults.defaultStageId === null))
    return err(whatsAppInputInvalid("pipeline and stage must be set together"));
  if (defaults.defaultPipelineId !== null && defaults.defaultStageId !== null) {
    const rows =
      await db.execute(sql`SELECT 1 FROM stages s JOIN pipelines p ON p.id = s.pipeline_id
      WHERE s.id = ${defaults.defaultStageId}::uuid AND p.id = ${defaults.defaultPipelineId}::uuid
        AND p.is_archived = false`);
    signal.throwIfAborted();
    if (rows.rows.length === 0)
      return err(whatsAppInputInvalid("stage does not belong to an active pipeline"));
  }
  if (defaults.defaultOwnerUserId !== null) {
    const rows = await db.execute(
      sql`SELECT 1 FROM users WHERE id = ${defaults.defaultOwnerUserId}::uuid AND is_active`,
    );
    signal.throwIfAborted();
    if (rows.rows.length === 0) return err(whatsAppInputInvalid("default owner not found"));
  }
  return ok(undefined);
}

async function validateMembers(
  db: Db,
  userIds: string[],
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  if (userIds.length === 0) return ok(undefined);
  const rows = await db.execute(sql`SELECT count(*)::int AS count FROM users
    WHERE id = ANY(${sql.param(userIds)}::uuid[]) AND is_active`);
  signal.throwIfAborted();
  const count = (rows.rows[0] as { count: number }).count;
  return count === new Set(userIds).size
    ? ok(undefined)
    : err(whatsAppInputInvalid("one or more members do not exist"));
}

async function replaceMembers(
  db: Db,
  accountId: string,
  userIds: string[],
  signal: AbortSignal,
): Promise<void> {
  const unique = [...new Set(userIds)];
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`DELETE FROM whatsapp_account_members WHERE account_id = ${accountId}::uuid`,
    );
    if (unique.length > 0)
      await tx.execute(sql`INSERT INTO whatsapp_account_members (account_id, user_id)
        SELECT ${accountId}::uuid, unnest(${sql.param(unique)}::uuid[])`);
  });
  signal.throwIfAborted();
}

export async function createWhatsAppAccount(
  deps: AdminDeps,
  actor: PermSetUser,
  input: { displayName: string; memberUserIds: string[] } & WhatsAppAccountDefaults,
  signal: AbortSignal,
): Promise<Result<WhatsAppCreatedAccount, AppError>> {
  const { db, evo } = deps;
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const members = await validateMembers(db, input.memberUserIds, signal);
  if (!members.ok) return members;
  const defaults = await validateDefaults(db, input, signal);
  if (!defaults.ok) return defaults;
  const id = randomUUID();
  const secret = randomBytes(WHATSAPP_SECRET_BYTES).toString("base64url");
  const instanceName = `${deps.instancePrefix}-${id.replaceAll("-", "").slice(0, INSTANCE_ID_LENGTH)}`;
  await db.execute(sql`INSERT INTO whatsapp_accounts
      (id, instance_name, display_name, status, webhook_secret, connected_by_user_id,
       default_pipeline_id, default_stage_id, default_owner_user_id)
    VALUES (${id}::uuid, ${instanceName}, ${input.displayName}, 'connecting', ${secret},
      ${actor.id}::uuid, ${input.defaultPipelineId}::uuid, ${input.defaultStageId}::uuid,
      ${input.defaultOwnerUserId}::uuid)`);
  signal.throwIfAborted();
  await replaceMembers(db, id, input.memberUserIds, signal);
  const created = await evo.createInstance(
    { instanceName, webhookUrl: deps.webhookUrlFor(id, secret) },
    signal,
  );
  if (!created.ok) {
    await db.execute(sql`DELETE FROM whatsapp_accounts WHERE id = ${id}::uuid`);
    return created;
  }
  if (created.value.token !== null)
    await db.execute(sql`UPDATE whatsapp_accounts
      SET instance_token_enc = ${encryptToken(created.value.token)} WHERE id = ${id}::uuid`);
  signal.throwIfAborted();
  let qr: QrResult | null = created.value.qr.base64 === null ? null : created.value.qr;
  if (qr === null) {
    const connected = await evo.connect(instanceName, signal);
    qr = connected.ok ? connected.value : null;
  }
  if (qr?.base64 != null) rememberQr(id, qr.base64);
  const account = await getAdminAccount(db, id, signal);
  if (!account.ok) return account;
  await publishWhatsAppAccountUpdated(db, id, actor.id, signal);
  return ok({ account: publicAdminAccount(account.value), qr: toQr(qr) });
}

export async function refreshWhatsAppQr(
  deps: AdminDeps,
  actor: PermSetUser,
  accountId: string,
  signal: AbortSignal,
): Promise<Result<WhatsAppQr | null, AppError>> {
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const account = await getAdminAccount(deps.db, accountId, signal);
  if (!account.ok) return account;
  const connected = await deps.evo.connect(account.value.instanceName, signal);
  if (!connected.ok) return connected;
  if (connected.value.base64 !== null) rememberQr(accountId, connected.value.base64);
  return ok(toQr(connected.value.base64 === null ? null : connected.value));
}

const STATE_TO_STATUS = {
  open: "connected",
  connecting: "connecting",
  close: "disconnected",
} as const;

export async function whatsAppAccountStatus(
  deps: AdminDeps,
  actor: PermSetUser,
  accountId: string,
  signal: AbortSignal,
): Promise<Result<WhatsAppAccountStatusResult, AppError>> {
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const account = await getAdminAccount(deps.db, accountId, signal);
  if (!account.ok) return account;
  const state = await deps.evo.connectionState(account.value.instanceName, signal);
  let status = account.value.status;
  let lastError = account.value.lastError;
  if (state.ok && state.value !== "unknown") {
    status = STATE_TO_STATUS[state.value];
    await deps.db.execute(sql`UPDATE whatsapp_accounts SET status = ${status}::whatsapp_account_status,
        last_error = NULL, updated_at = now() WHERE id = ${accountId}::uuid`);
    signal.throwIfAborted();
    lastError = null;
  } else if (!state.ok) {
    lastError = "Não foi possível consultar o servidor de WhatsApp";
    await deps.db.execute(
      sql`UPDATE whatsapp_accounts SET last_error = ${lastError}, updated_at = now()
        WHERE id = ${accountId}::uuid`,
    );
    signal.throwIfAborted();
  }
  const cached = latestQr(accountId);
  return ok({
    status,
    phone: account.value.phone,
    lastError,
    qr: cached === null || status === "connected" ? null : { base64: cached, pairingCode: null },
  });
}

async function afterAccountChange(
  deps: AdminDeps,
  actor: PermSetUser,
  accountId: string,
  signal: AbortSignal,
): Promise<Result<AdminAccountRecord, AppError>> {
  await publishWhatsAppAccountUpdated(deps.db, accountId, actor.id, signal);
  return getAdminAccount(deps.db, accountId, signal);
}

export async function setWhatsAppMembers(
  deps: AdminDeps,
  actor: PermSetUser,
  args: { accountId: string; memberUserIds: string[] },
  signal: AbortSignal,
): Promise<Result<AdminAccountRecord, AppError>> {
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const account = await getAdminAccount(deps.db, args.accountId, signal);
  if (!account.ok) return account;
  const valid = await validateMembers(deps.db, args.memberUserIds, signal);
  if (!valid.ok) return valid;
  await publishWhatsAppAccountUpdated(deps.db, args.accountId, actor.id, signal);
  await replaceMembers(deps.db, args.accountId, args.memberUserIds, signal);
  return afterAccountChange(deps, actor, args.accountId, signal);
}

export async function setWhatsAppDefaults(
  deps: AdminDeps,
  actor: PermSetUser,
  args: { accountId: string } & WhatsAppAccountDefaults,
  signal: AbortSignal,
): Promise<Result<AdminAccountRecord, AppError>> {
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const account = await getAdminAccount(deps.db, args.accountId, signal);
  if (!account.ok) return account;
  const valid = await validateDefaults(deps.db, args, signal);
  if (!valid.ok) return valid;
  await deps.db.execute(sql`UPDATE whatsapp_accounts SET
      default_pipeline_id = ${args.defaultPipelineId}::uuid, default_stage_id = ${args.defaultStageId}::uuid,
      default_owner_user_id = ${args.defaultOwnerUserId}::uuid, updated_at = now()
    WHERE id = ${args.accountId}::uuid`);
  signal.throwIfAborted();
  return afterAccountChange(deps, actor, args.accountId, signal);
}

export async function disconnectWhatsAppAccount(
  deps: AdminDeps,
  actor: PermSetUser,
  accountId: string,
  signal: AbortSignal,
): Promise<Result<AdminAccountRecord, AppError>> {
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const account = await getAdminAccount(deps.db, accountId, signal);
  if (!account.ok) return account;
  const out = await deps.evo.logout(account.value.instanceName, signal);
  if (!out.ok && out.error.id !== ERROR_IDS.WA_EVOLUTION_HTTP_FAILED) return out;
  await deps.db.execute(sql`UPDATE whatsapp_accounts SET status = 'disconnected', updated_at = now()
    WHERE id = ${accountId}::uuid`);
  signal.throwIfAborted();
  forgetQr(accountId);
  return afterAccountChange(deps, actor, accountId, signal);
}

async function deleteStoredMedia(
  db: Db,
  storage: MediaStorageClient,
  accountId: string,
  signal: AbortSignal,
): Promise<void> {
  const rows = await db.execute(sql`SELECT m.media_key FROM whatsapp_messages m
    JOIN whatsapp_conversations c ON c.id = m.conversation_id
    WHERE c.account_id = ${accountId}::uuid AND m.media_key IS NOT NULL`);
  signal.throwIfAborted();
  const keys = (rows.rows as { media_key: string }[]).map((r) => r.media_key);
  for (let i = 0; i < keys.length; i += MEDIA_DELETE_CHUNK) {
    await Promise.all(
      keys.slice(i, i + MEDIA_DELETE_CHUNK).map((key) => storage.deleteObject(key, signal)),
    );
  }
}

export async function deleteWhatsAppAccount(
  deps: AdminDeps & { storage: MediaStorageClient },
  actor: PermSetUser,
  accountId: string,
  signal: AbortSignal,
): Promise<Result<void, AppError>> {
  const allowed = requireManage(actor);
  if (!allowed.ok) return allowed;
  const account = await getAdminAccount(deps.db, accountId, signal);
  if (!account.ok) return account;
  const removed = await deps.evo.deleteInstance(account.value.instanceName, signal);
  if (!removed.ok && !isAlreadyGone(removed.error)) return removed;
  await publishWhatsAppAccountUpdated(deps.db, accountId, actor.id, signal);
  await deleteStoredMedia(deps.db, deps.storage, accountId, signal);
  await deps.db.execute(sql`DELETE FROM whatsapp_accounts WHERE id = ${accountId}::uuid`);
  signal.throwIfAborted();
  forgetQr(accountId);
  return ok(undefined);
}
