import { applyMergeFields } from "../merge";
import { MERGE_TOKEN_FIELDS } from "../mergeTokens";
import { sanitizeAuthorHtml } from "../sanitizeHtml";

const LEFTOVER = /\{\{([^{}]*)\}\}/g;
const BRACES = /\{\{|\}\}/;
const TAG = /<[^>]*>/g;
const NBSP = /&nbsp;/g;

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

const escapeHtml = (value: string): string => value.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);

export type RenderResult =
  | { ok: true; subject: string; html: string }
  | { ok: false; missing: string[] };

function tokenLabel(token: string): string {
  return MERGE_TOKEN_FIELDS.find((field) => field.token === token)?.label ?? token;
}

function leftovers(text: string): string[] {
  const found = [...text.matchAll(LEFTOVER)].map((m) =>
    tokenLabel((m[1] ?? "").replace(TAG, "").replace(NBSP, " ").trim()),
  );
  if (found.length === 0 && BRACES.test(text)) return ["chaves {{ }} incompletas"];
  return found;
}

function filled(ctx: Record<string, string>, asHtml: boolean): Record<string, string> {
  return Object.fromEntries(
    Object.entries(ctx)
      .filter(([, value]) => value.trim() !== "")
      .map(([key, value]) => [key, asHtml ? escapeHtml(value.trim()) : value.trim()]),
  );
}

export function renderBulkMessage(
  template: { subject: string; bodyHtml: string },
  ctx: Record<string, string>,
): RenderResult {
  const keep = { keepUnresolved: true };
  const subject = applyMergeFields(template.subject, filled(ctx, false), keep);
  const html = applyMergeFields(sanitizeAuthorHtml(template.bodyHtml), filled(ctx, true), keep);
  const missing = [...new Set([...leftovers(subject), ...leftovers(html)])];
  return missing.length > 0 ? { ok: false, missing } : { ok: true, subject, html };
}

export function composeBody(html: string, signatureHtml: string, unsubscribeUrl: string): string {
  const signature = signatureHtml === "" ? "" : sanitizeAuthorHtml(signatureHtml);
  const footer = `<p style="font-size:12px;color:#777777">Não quer mais receber estes e-mails? <a href="${unsubscribeUrl}">Descadastrar</a></p>`;
  return `${html}${signature}${footer}`;
}
