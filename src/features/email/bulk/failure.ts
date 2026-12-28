import type { ProviderSendOutcome } from "../provider/types";

export type BulkFailureKind = "auth" | "limit" | "invalid_address" | "rejected" | "uncertain";

const AUTH_CODES = new Set([530, 534, 535]);
const LIMIT_TEXT =
  /limit|unusual|exceed|quota|too many|blocked|throttl|spam|policy|5\.4\.6|5\.7\./i;
const BAD_ADDRESS_TEXT = /5\.1\.[0-9]|user unknown|no such user|mailbox (not found|unavailable)/i;

interface Detail {
  code: number | null;
  transport: string;
  response: string;
}

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

function detailOf(context: Record<string, unknown> | undefined): Detail {
  const raw = context?.smtpStatus;
  return {
    code: typeof raw === "number" ? raw : null,
    transport: textOf(context?.smtpCode),
    response: textOf(context?.smtpResponse),
  };
}

export function classifyBulkFailure(
  outcome: Exclude<ProviderSendOutcome, { kind: "sent" }>,
): BulkFailureKind {
  if (outcome.kind === "retry_later") return "limit";
  const { code, transport, response } = detailOf(outcome.error.context);
  const apiStatus = outcome.error.context?.status;
  if (apiStatus === 401) return "auth";
  if (apiStatus === 403 || apiStatus === 429) return "limit";
  if (transport === "EAUTH" || (code !== null && AUTH_CODES.has(code))) return "auth";
  if (outcome.kind === "unknown") return "uncertain";
  if (BAD_ADDRESS_TEXT.test(response)) return "invalid_address";
  return LIMIT_TEXT.test(response) ? "limit" : "rejected";
}
