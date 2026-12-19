import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  WHATSAPP_BULK_CAMPAIGN_STATUS,
  WHATSAPP_BULK_RECIPIENT_STATUS,
} from "@/constants/whatsappBulk";
import { users } from "./identity";
import { whatsappAccounts } from "./whatsapp";

export const whatsappBulkCampaignStatus = pgEnum(
  "whatsapp_bulk_campaign_status",
  WHATSAPP_BULK_CAMPAIGN_STATUS,
);
export const whatsappBulkRecipientStatus = pgEnum(
  "whatsapp_bulk_recipient_status",
  WHATSAPP_BULK_RECIPIENT_STATUS,
);

export const whatsappBulkCampaigns = pgTable(
  "whatsapp_bulk_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => whatsappAccounts.id, { onDelete: "cascade" }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    messageTemplate: text("message_template").notNull(),
    status: whatsappBulkCampaignStatus("status").notNull().default("draft"),
    intervalMinSeconds: integer("interval_min_seconds").notNull(),
    intervalMaxSeconds: integer("interval_max_seconds").notNull(),
    dailyLimit: integer("daily_limit").notNull(),
    windowStartHour: integer("window_start_hour").notNull(),
    windowEndHour: integer("window_end_hour").notNull(),
    invalidCount: integer("invalid_count").notNull().default(0),
    duplicateCount: integer("duplicate_count").notNull().default(0),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    nextSendAt: timestamp("next_send_at", { withTimezone: true }),
    lastNote: text("last_note"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("whatsapp_bulk_campaigns_account_idx").on(t.accountId, t.createdAt.desc()),
    index("whatsapp_bulk_campaigns_status_idx").on(t.status),
  ],
);

export const whatsappBulkRecipients = pgTable(
  "whatsapp_bulk_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => whatsappBulkCampaigns.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    phone: text("phone").notNull(),
    phoneKey: text("phone_key").notNull(),
    name: text("name"),
    variables: jsonb("variables").$type<Record<string, string>>().notNull().default({}),
    status: whatsappBulkRecipientStatus("status").notNull().default("pending"),
    error: text("error"),
    messageId: uuid("message_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    index("whatsapp_bulk_recipients_queue_idx").on(t.campaignId, t.status, t.position),
    index("whatsapp_bulk_recipients_phone_key_idx").on(t.phoneKey, t.status),
    index("whatsapp_bulk_recipients_sent_idx").on(t.sentAt),
  ],
);

export const whatsappOptouts = pgTable(
  "whatsapp_optouts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    phoneKey: text("phone_key").notNull(),
    phone: text("phone").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("whatsapp_optouts_phone_key_uq").on(t.phoneKey)],
);
