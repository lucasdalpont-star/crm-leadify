import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  WHATSAPP_ACCOUNT_STATUS,
  WHATSAPP_MESSAGE_DIRECTION,
  WHATSAPP_MESSAGE_STATUS,
  WHATSAPP_MESSAGE_TYPE,
} from "@/constants/whatsapp";
import { deals } from "./deals";
import { users } from "./identity";
import { persons } from "./persons";
import { pipelines } from "./pipelines";
import { stages } from "./stages";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const whatsappAccountStatus = pgEnum("whatsapp_account_status", WHATSAPP_ACCOUNT_STATUS);
export const whatsappMessageDirection = pgEnum(
  "whatsapp_message_direction",
  WHATSAPP_MESSAGE_DIRECTION,
);
export const whatsappMessageType = pgEnum("whatsapp_message_type", WHATSAPP_MESSAGE_TYPE);
export const whatsappMessageStatus = pgEnum("whatsapp_message_status", WHATSAPP_MESSAGE_STATUS);

export const whatsappAccounts = pgTable("whatsapp_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  instanceName: text("instance_name").notNull().unique(),
  displayName: text("display_name").notNull(),
  phone: text("phone"),
  status: whatsappAccountStatus("status").notNull().default("disconnected"),
  webhookSecret: text("webhook_secret").notNull(),
  instanceTokenEnc: bytea("instance_token_enc"),
  connectedByUserId: uuid("connected_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  defaultPipelineId: uuid("default_pipeline_id").references(() => pipelines.id, {
    onDelete: "set null",
  }),
  defaultStageId: uuid("default_stage_id").references(() => stages.id, { onDelete: "set null" }),
  defaultOwnerUserId: uuid("default_owner_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  lastEventAt: timestamp("last_event_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappAccountMembers = pgTable(
  "whatsapp_account_members",
  {
    accountId: uuid("account_id")
      .notNull()
      .references(() => whatsappAccounts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.userId] })],
);

export const whatsappConversations = pgTable(
  "whatsapp_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => whatsappAccounts.id, { onDelete: "cascade" }),
    remoteJid: text("remote_jid").notNull(),
    isGroup: boolean("is_group").notNull().default(false),
    contactPhone: text("contact_phone"),
    contactName: text("contact_name"),
    contactAvatarUrl: text("contact_avatar_url"),
    contactAvatarCheckedAt: timestamp("contact_avatar_checked_at", { withTimezone: true }),
    personId: uuid("person_id").references(() => persons.id, { onDelete: "set null" }),
    dealId: uuid("deal_id").references(() => deals.id, { onDelete: "set null" }),
    assignedUserId: uuid("assigned_user_id").references(() => users.id, { onDelete: "set null" }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    lastMessagePreview: text("last_message_preview"),
    unreadCount: integer("unread_count").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("whatsapp_conversations_account_jid_uq").on(t.accountId, t.remoteJid),
    index("whatsapp_conversations_account_last_message_idx").on(
      t.accountId,
      t.lastMessageAt.desc(),
    ),
    index("whatsapp_conversations_person_idx").on(t.personId),
    index("whatsapp_conversations_deal_idx").on(t.dealId),
  ],
);

export const whatsappMessages = pgTable(
  "whatsapp_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => whatsappConversations.id, { onDelete: "cascade" }),
    waMessageId: text("wa_message_id").notNull(),
    direction: whatsappMessageDirection("direction").notNull(),
    type: whatsappMessageType("type").notNull(),
    text: text("text"),
    mediaKey: text("media_key"),
    mediaMime: text("media_mime"),
    mediaName: text("media_name"),
    mediaSize: integer("media_size"),
    mediaSeconds: integer("media_seconds"),
    mediaSha256: text("media_sha256"),
    stickerFavoritedAt: timestamp("sticker_favorited_at", { withTimezone: true }),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    quotedWaMessageId: text("quoted_wa_message_id"),
    reactionEmoji: text("reaction_emoji"),
    status: whatsappMessageStatus("status").notNull().default("pending"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    sentByUserId: uuid("sent_by_user_id").references(() => users.id, { onDelete: "set null" }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("whatsapp_messages_conversation_wa_uq").on(t.conversationId, t.waMessageId),
    index("whatsapp_messages_conversation_sent_idx").on(t.conversationId, t.sentAt.desc()),
  ],
);

export type WhatsAppAccount = typeof whatsappAccounts.$inferSelect;
export type WhatsAppConversation = typeof whatsappConversations.$inferSelect;
export type WhatsAppMessage = typeof whatsappMessages.$inferSelect;
