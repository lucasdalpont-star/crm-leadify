import { type SQL, sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import { WHATSAPP_DEAL_CONVERSATION_LIMIT } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { canSeeLinkedDeal, canSeeLinkedPerson } from "@/features/email/emailVisibility";
import type { PermSetUser } from "@/features/permissions/effective";
import { err, type Result } from "@/types/result";
import { memberOf, whatsAppAccountNotFound } from "./access";
import { readMessagesPage } from "./messageRows";
import { isoUtc } from "./sqlTime";
import type { WhatsAppDealConversation, WhatsAppMessagePage } from "./types";

interface DealConversationSqlRow {
  id: string;
  account_id: string;
  account_name: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_avatar_url: string | null;
  last_message_preview: string | null;
  last_message_at: string | null;
  message_count: number;
  unread_count: number;
  archived: boolean;
}

async function queryConversations(
  db: Db,
  actor: PermSetUser,
  where: SQL,
  signal: AbortSignal,
): Promise<WhatsAppDealConversation[]> {
  const rows = await db.execute(sql`SELECT c.id, c.account_id, a.display_name AS account_name,
      c.contact_name, c.contact_phone, c.contact_avatar_url, c.last_message_preview,
      ${isoUtc(sql`c.last_message_at`)} AS last_message_at,
      (SELECT count(*)::int FROM whatsapp_messages m
        WHERE m.conversation_id = c.id AND m.type <> 'reaction') AS message_count,
      c.unread_count, c.archived_at IS NOT NULL AS archived
    FROM whatsapp_conversations c JOIN whatsapp_accounts a ON a.id = c.account_id
    WHERE ${memberOf(actor.id, sql`c.account_id`)} AND c.last_message_at IS NOT NULL AND ${where}
    ORDER BY c.last_message_at DESC, c.id DESC LIMIT ${WHATSAPP_DEAL_CONVERSATION_LIMIT}`);
  signal.throwIfAborted();
  return (rows.rows as unknown as DealConversationSqlRow[]).map((r) => ({
    id: r.id,
    accountId: r.account_id,
    accountDisplayName: r.account_name,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    contactAvatarUrl: r.contact_avatar_url,
    lastMessagePreview: r.last_message_preview,
    lastMessageAt: r.last_message_at,
    messageCount: Number(r.message_count),
    unreadCount: r.unread_count,
    archived: r.archived,
  }));
}

const dealScope = (dealId: string): SQL => sql`(c.deal_id = ${dealId}::uuid
  OR (c.deal_id IS NULL AND c.person_id IS NOT NULL AND c.person_id =
    (SELECT d.person_id FROM deals d WHERE d.id = ${dealId}::uuid AND d.deleted_at IS NULL)))`;

export async function listDealWhatsAppConversations(
  db: Db,
  actor: PermSetUser,
  dealId: string,
  signal: AbortSignal,
): Promise<WhatsAppDealConversation[]> {
  if (!(await canSeeLinkedDeal(db, actor, dealId, signal))) return [];
  return queryConversations(db, actor, dealScope(dealId), signal);
}

export async function listPersonWhatsAppConversations(
  db: Db,
  actor: PermSetUser,
  personId: string,
  signal: AbortSignal,
): Promise<WhatsAppDealConversation[]> {
  if (!(await canSeeLinkedPerson(db, actor, personId, signal))) return [];
  return queryConversations(db, actor, sql`c.person_id = ${personId}::uuid`, signal);
}

export async function getDealWhatsAppMessages(
  db: Db,
  actor: PermSetUser,
  args: { dealId: string; conversationId: string; cursor?: string },
  signal: AbortSignal,
): Promise<Result<WhatsAppMessagePage, AppError>> {
  const allowed = await listDealWhatsAppConversations(db, actor, args.dealId, signal);
  if (!allowed.some((c) => c.id === args.conversationId))
    return err(whatsAppAccountNotFound({ conversationId: args.conversationId }));
  return readMessagesPage(db, { conversationId: args.conversationId, cursor: args.cursor }, signal);
}
