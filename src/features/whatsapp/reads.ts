import { type SQL, sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import { WHATSAPP_LIST_PAGE_SIZE, type WhatsAppAccountStatus } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { err, ok, type Result } from "@/types/result";
import { isWhatsAppMember, memberOf, whatsAppAccountNotFound } from "./access";
import { decodeWhatsAppCursor, encodeWhatsAppCursor } from "./cursor";
import { readMessagesPage } from "./messageRows";
import { isoUtc, sortKey } from "./sqlTime";
import type {
  WhatsAppAccountSummary,
  WhatsAppConversationDetail,
  WhatsAppConversationPage,
  WhatsAppConversationRow,
  WhatsAppListView,
} from "./types";

interface ConversationSqlRow {
  id: string;
  account_id: string;
  is_group: boolean;
  contact_name: string | null;
  contact_phone: string | null;
  contact_avatar_url: string | null;
  person_id: string | null;
  person_name: string | null;
  deal_id: string | null;
  deal_title: string | null;
  assigned_user_id: string | null;
  assigned_name: string | null;
  last_message_at: string | null;
  sort_key: string | null;
  last_message_preview: string | null;
  unread_count: number;
  archived: boolean;
}

export const conversationColumns = sql`c.id, c.account_id, c.is_group, c.contact_name,
  c.contact_phone, c.contact_avatar_url, c.person_id, p.name AS person_name, c.deal_id,
  d.title AS deal_title, c.assigned_user_id, u.name AS assigned_name,
  ${isoUtc(sql`c.last_message_at`)} AS last_message_at,
  ${sortKey(sql`c.last_message_at`)} AS sort_key, c.last_message_preview, c.unread_count,
  c.archived_at IS NOT NULL AS archived`;

export const conversationJoins = sql`FROM whatsapp_conversations c
  LEFT JOIN persons p ON p.id = c.person_id AND p.deleted_at IS NULL
  LEFT JOIN deals d ON d.id = c.deal_id AND d.deleted_at IS NULL
  LEFT JOIN users u ON u.id = c.assigned_user_id`;

export function toConversationRow(r: ConversationSqlRow): WhatsAppConversationRow {
  return {
    id: r.id,
    accountId: r.account_id,
    isGroup: r.is_group,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    contactAvatarUrl: r.contact_avatar_url,
    personId: r.person_id,
    personName: r.person_name,
    dealId: r.deal_id,
    dealTitle: r.deal_title,
    assignedUserId: r.assigned_user_id,
    assignedUserName: r.assigned_name,
    lastMessageAt: r.last_message_at,
    lastMessagePreview: r.last_message_preview,
    unreadCount: r.unread_count,
    archived: r.archived,
  };
}

export async function listWhatsAppAccountsForActor(
  db: Db,
  actorId: string,
  signal: AbortSignal,
): Promise<WhatsAppAccountSummary[]> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT a.id, a.display_name, a.phone, a.status,
      count(c.id) FILTER (WHERE c.unread_count > 0)::int AS unread
    FROM whatsapp_accounts a
    JOIN whatsapp_account_members m ON m.account_id = a.id AND m.user_id = ${actorId}::uuid
    LEFT JOIN whatsapp_conversations c ON c.account_id = a.id AND c.archived_at IS NULL
      AND c.is_group = false
    GROUP BY a.id ORDER BY lower(a.display_name), a.id`);
  signal.throwIfAborted();
  return (
    rows.rows as {
      id: string;
      display_name: string;
      phone: string | null;
      status: WhatsAppAccountStatus;
      unread: number;
    }[]
  ).map((r) => ({
    id: r.id,
    displayName: r.display_name,
    phone: r.phone,
    status: r.status,
    unread: r.unread,
  }));
}

function viewPredicate(view: WhatsAppListView, actorId: string): SQL {
  switch (view) {
    case "archived":
      return sql`c.archived_at IS NOT NULL`;
    case "unassigned":
      return sql`c.archived_at IS NULL AND c.assigned_user_id IS NULL`;
    case "mine":
      return sql`c.archived_at IS NULL AND c.assigned_user_id = ${actorId}::uuid`;
    case "unread":
      return sql`c.archived_at IS NULL AND c.unread_count > 0`;
    case "read":
      return sql`c.archived_at IS NULL AND c.unread_count = 0`;
    case "inbox":
      return sql`c.archived_at IS NULL`;
  }
}

export async function listWhatsAppConversations(
  db: Db,
  args: { actorId: string; accountId?: string; view: WhatsAppListView; cursor?: string },
  signal: AbortSignal,
): Promise<Result<WhatsAppConversationPage, AppError>> {
  const cursor = args.cursor === undefined ? null : decodeWhatsAppCursor(args.cursor);
  if (cursor !== null && !cursor.ok) return err(cursor.error);
  if (
    args.accountId !== undefined &&
    !(await isWhatsAppMember(db, { actorId: args.actorId, accountId: args.accountId }, signal))
  )
    return err(whatsAppAccountNotFound({ accountId: args.accountId }));
  const scope =
    args.accountId === undefined ? sql`true` : sql`c.account_id = ${args.accountId}::uuid`;
  const after: SQL =
    cursor === null
      ? sql`true`
      : sql`(c.last_message_at, c.id) < (${cursor.value.at}::timestamptz, ${cursor.value.id}::uuid)`;
  const rows = await db.execute(sql`SELECT ${conversationColumns} ${conversationJoins}
    WHERE ${memberOf(args.actorId, sql`c.account_id`)} AND ${scope}
      AND c.is_group = false AND c.last_message_at IS NOT NULL AND ${viewPredicate(args.view, args.actorId)} AND ${after}
    ORDER BY c.last_message_at DESC, c.id DESC LIMIT ${WHATSAPP_LIST_PAGE_SIZE + 1}`);
  signal.throwIfAborted();
  const page = rows.rows as unknown as ConversationSqlRow[];
  const shown = page.slice(0, WHATSAPP_LIST_PAGE_SIZE);
  const last = shown.at(-1);
  return ok({
    rows: shown.map(toConversationRow),
    nextCursor:
      page.length > WHATSAPP_LIST_PAGE_SIZE && last?.sort_key != null
        ? encodeWhatsAppCursor({ at: last.sort_key, id: last.id })
        : null,
  });
}

export async function getWhatsAppConversation(
  db: Db,
  args: { actorId: string; conversationId: string; cursor?: string },
  signal: AbortSignal,
): Promise<Result<WhatsAppConversationDetail, AppError>> {
  signal.throwIfAborted();
  const found = await db.execute(sql`SELECT ${conversationColumns},
      a.display_name AS account_name, a.phone AS account_phone, a.status AS account_status
    ${conversationJoins} JOIN whatsapp_accounts a ON a.id = c.account_id
    WHERE c.id = ${args.conversationId}::uuid AND ${memberOf(args.actorId, sql`c.account_id`)}`);
  signal.throwIfAborted();
  const row = found.rows[0] as
    | (ConversationSqlRow & {
        account_name: string;
        account_phone: string | null;
        account_status: WhatsAppAccountStatus;
      })
    | undefined;
  if (row === undefined)
    return err(whatsAppAccountNotFound({ conversationId: args.conversationId }));
  const page = await readMessagesPage(db, { conversationId: row.id, cursor: args.cursor }, signal);
  if (!page.ok) return page;
  return ok({
    conversation: toConversationRow(row),
    account: {
      id: row.account_id,
      displayName: row.account_name,
      phone: row.account_phone,
      status: row.account_status,
    },
    canReply: row.account_status === "connected",
    messages: page.value.messages,
    nextCursor: page.value.nextCursor,
  });
}
