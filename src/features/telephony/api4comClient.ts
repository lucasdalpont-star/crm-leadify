import type { z } from "zod";
import { AppError, ERROR_IDS, type ErrorId } from "@/constants/errorIds";
import { err, ok, type Result } from "@/types/result";
import { toApiTime } from "./apiTime";
import {
  API4COM_BASE_URL,
  API4COM_CALL_TIMEOUT_MS,
  API4COM_GATEWAY,
  API4COM_REQUEST_TIMEOUT_MS,
  API4COM_SIP_GATEWAY,
  API4COM_WEBHOOK_TYPES,
  API4COM_WEBHOOK_VERSION,
  CALL_SYNC_PAGE_SIZE,
} from "./constants";
import {
  callListResponse,
  callResponse,
  extensionResponse,
  integrationListResponse,
  integrationResponse,
  profileResponse,
} from "./schemas";

const ERROR_BY_STATUS: ReadonlyMap<number, ErrorId> = new Map<number, ErrorId>([
  [401, ERROR_IDS.TEL_TOKEN_INVALID],
  [402, ERROR_IDS.TEL_PLAN],
  [403, ERROR_IDS.TEL_PLAN],
  [404, ERROR_IDS.TEL_EXTENSION_NOT_FOUND],
  [422, ERROR_IDS.TEL_NUMBER_INVALID],
  [424, ERROR_IDS.TEL_WEBPHONE_OFFLINE],
  [429, ERROR_IDS.TEL_RATE_LIMITED],
]);

interface Call<T> {
  token: string;
  method: "GET" | "PATCH" | "POST" | "DELETE";
  path: string;
  body?: unknown;
  timeoutMs: number;
  schema: z.ZodType<T> | null;
}

function failure(id: ErrorId, context: Record<string, unknown>): Result<never, AppError> {
  return err(new AppError(id, "api4com request failed", context));
}

function statusError(status: number): ErrorId {
  const known = ERROR_BY_STATUS.get(status);
  if (known !== undefined) return known;
  return status >= 500 ? ERROR_IDS.TEL_UNAVAILABLE : ERROR_IDS.TEL_REQUEST_FAILED;
}

async function request<T>(call: Call<T>, signal: AbortSignal): Promise<Result<T, AppError>> {
  const { token, method, path, body, timeoutMs, schema } = call;
  let response: Response;
  let payload: unknown = null;
  try {
    response = await fetch(`${API4COM_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    });
    if (response.ok && schema !== null) payload = await response.json();
  } catch {
    signal.throwIfAborted();
    return failure(ERROR_IDS.TEL_NO_RESPONSE, { method });
  }
  if (!response.ok) return failure(statusError(response.status), { status: response.status });
  if (schema === null) return ok(undefined as T);
  const parsed = schema.safeParse(payload);
  return parsed.success
    ? ok(parsed.data)
    : failure(ERROR_IDS.TEL_REQUEST_FAILED, { reason: "unexpected response" });
}

function query(gateway: string): string {
  return `/integrations?filter[where][gateway]=${gateway}`;
}

export function fetchProfile(token: string, signal: AbortSignal) {
  return request(
    {
      token,
      method: "GET",
      path: "/users/me",
      timeoutMs: API4COM_REQUEST_TIMEOUT_MS,
      schema: profileResponse,
    },
    signal,
  );
}

export async function fetchExtension(
  token: string,
  signal: AbortSignal,
): Promise<Result<string, AppError>> {
  const r = await request(
    {
      token,
      method: "GET",
      path: query(API4COM_SIP_GATEWAY),
      timeoutMs: API4COM_REQUEST_TIMEOUT_MS,
      schema: extensionResponse,
    },
    signal,
  );
  if (!r.ok) return r;
  const extension = r.value[0]?.metadata.username;
  return extension === undefined ? failure(ERROR_IDS.TEL_NO_EXTENSION, {}) : ok(extension);
}

export async function saveWebhook(
  token: string,
  webhookUrl: string,
  signal: AbortSignal,
): Promise<Result<number, AppError>> {
  const existing = await request(
    {
      token,
      method: "GET",
      path: query(API4COM_GATEWAY),
      timeoutMs: API4COM_REQUEST_TIMEOUT_MS,
      schema: integrationListResponse,
    },
    signal,
  );
  if (!existing.ok) return existing;
  const id = existing.value.find((i) => i.gateway === API4COM_GATEWAY)?.id;
  const saved = await request(
    {
      token,
      method: "PATCH",
      path: "/integrations",
      body: {
        ...(id === undefined ? {} : { id }),
        gateway: API4COM_GATEWAY,
        webhook: true,
        webhookConstraint: { metadata: { gateway: API4COM_GATEWAY } },
        metadata: {
          webhookUrl,
          webhookVersion: API4COM_WEBHOOK_VERSION,
          webhookTypes: API4COM_WEBHOOK_TYPES,
        },
      },
      timeoutMs: API4COM_REQUEST_TIMEOUT_MS,
      schema: integrationResponse,
    },
    signal,
  );
  return saved.ok ? ok(saved.value.id) : saved;
}

export function removeWebhook(token: string, integrationId: number, signal: AbortSignal) {
  return request<undefined>(
    {
      token,
      method: "DELETE",
      path: `/integrations/${integrationId}`,
      timeoutMs: API4COM_REQUEST_TIMEOUT_MS,
      schema: null,
    },
    signal,
  );
}

export async function placeCall(
  token: string,
  input: { extension: string; called: string; callRef: string },
  signal: AbortSignal,
): Promise<Result<string, AppError>> {
  const r = await request(
    {
      token,
      method: "POST",
      path: "/calls",
      body: {
        extension: input.extension,
        caller: input.extension,
        called: input.called,
        metadata: { gateway: API4COM_GATEWAY, callRef: input.callRef },
      },
      timeoutMs: API4COM_CALL_TIMEOUT_MS,
      schema: callResponse,
    },
    signal,
  );
  return r.ok ? ok(r.value.id) : r;
}

export function listCalls(
  token: string,
  input: { since: Date; page: number },
  signal: AbortSignal,
) {
  const filter = {
    where: { started_at: { gte: toApiTime(input.since) } },
    order: "started_at DESC",
    limit: CALL_SYNC_PAGE_SIZE,
  };
  const params = new URLSearchParams({ page: String(input.page), filter: JSON.stringify(filter) });
  return request(
    {
      token,
      method: "GET",
      path: `/calls?${params.toString()}`,
      timeoutMs: API4COM_REQUEST_TIMEOUT_MS,
      schema: callListResponse,
    },
    signal,
  );
}
