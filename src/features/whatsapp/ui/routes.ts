import type { WhatsAppListView } from "../types";

export const WA_INBOX_PATH = "/inbox/whatsapp";
export const WA_SETTINGS_PATH = "/settings/whatsapp";
export const WA_HISTORY_ID_PREFIX = "wa-";

const VIEWS: readonly WhatsAppListView[] = [
  "inbox",
  "unread",
  "read",
  "mine",
  "unassigned",
  "archived",
];

export function parseWaView(raw: string | string[] | null | undefined): WhatsAppListView {
  return VIEWS.find((v) => v === raw) ?? "inbox";
}

const viewQuery = (view: WhatsAppListView): string => (view === "inbox" ? "" : `?view=${view}`);

export function waListHref(accountId: string | null, view: WhatsAppListView = "inbox"): string {
  const base = accountId === null ? WA_INBOX_PATH : `${WA_INBOX_PATH}/${accountId}`;
  return `${base}${viewQuery(view)}`;
}

export function waConversationHref(
  accountId: string,
  conversationId: string,
  view: WhatsAppListView = "inbox",
): string {
  return `${WA_INBOX_PATH}/${accountId}/${conversationId}${viewQuery(view)}`;
}
