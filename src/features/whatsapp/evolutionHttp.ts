import { AppError, ERROR_IDS } from "@/constants/errorIds";
import { WHATSAPP_EVOLUTION_TIMEOUT_MS } from "@/constants/whatsapp";
import { err, ok, type Result } from "@/types/result";

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface EvolutionHttpConfig {
  baseUrl: string;
  apiKey: string;
  fetch?: FetchLike;
}

export interface EvolutionRequest {
  method: "GET" | "POST" | "DELETE";
  path: string;
  body?: unknown;
  timeoutMs?: number;
}

const RESPONSE_MESSAGE_LIMIT = 300;

function describeFailure(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const record = payload as Record<string, unknown>;
  const response = record.response;
  const inner =
    typeof response === "object" && response !== null
      ? (response as Record<string, unknown>).message
      : undefined;
  const candidate = inner ?? record.message ?? record.error;
  const text = Array.isArray(candidate) ? candidate.map(String).join(", ") : candidate;
  return typeof text === "string" ? text.slice(0, RESPONSE_MESSAGE_LIMIT) : "";
}

async function readJson(res: Response): Promise<unknown> {
  const raw = await res.text();
  if (raw === "") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export async function evolutionRequest(
  config: EvolutionHttpConfig,
  req: EvolutionRequest,
  signal: AbortSignal,
): Promise<Result<unknown, AppError>> {
  signal.throwIfAborted();
  const doFetch: FetchLike = config.fetch ?? ((input, init) => fetch(input, init));
  const timeout = AbortSignal.timeout(req.timeoutMs ?? WHATSAPP_EVOLUTION_TIMEOUT_MS);
  let res: Response;
  try {
    res = await doFetch(`${config.baseUrl}${req.path}`, {
      method: req.method,
      headers: { apikey: config.apiKey, "content-type": "application/json" },
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
      signal: AbortSignal.any([signal, timeout]),
    });
  } catch (cause) {
    signal.throwIfAborted();
    return err(
      new AppError(ERROR_IDS.WA_EVOLUTION_NETWORK_FAILED, "Evolution API unreachable", {
        path: req.path,
        timedOut: timeout.aborted,
        cause: cause instanceof Error ? cause.name : "unknown",
      }),
    );
  }
  let payload: unknown;
  try {
    payload = await readJson(res);
  } catch (cause) {
    signal.throwIfAborted();
    return err(
      new AppError(ERROR_IDS.WA_EVOLUTION_NETWORK_FAILED, "Evolution API body read failed", {
        path: req.path,
        cause: cause instanceof Error ? cause.name : "unknown",
      }),
    );
  }
  if (res.status === 401 || res.status === 403) {
    return err(
      new AppError(ERROR_IDS.WA_EVOLUTION_UNAUTHORIZED, "Evolution API rejected the key", {
        path: req.path,
        status: res.status,
      }),
    );
  }
  if (!res.ok) {
    return err(
      new AppError(ERROR_IDS.WA_EVOLUTION_HTTP_FAILED, "Evolution API request failed", {
        path: req.path,
        status: res.status,
        detail: describeFailure(payload),
      }),
    );
  }
  if (payload === undefined) {
    return err(
      new AppError(ERROR_IDS.WA_EVOLUTION_PARSE_FAILED, "Evolution API returned invalid JSON", {
        path: req.path,
      }),
    );
  }
  return ok(payload);
}
