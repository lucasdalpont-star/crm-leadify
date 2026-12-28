import { sql } from "drizzle-orm";
import {
  boolean,
  check,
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
  EMAIL_BULK_CAMPAIGN_STATUS,
  EMAIL_BULK_MAX_DAILY_LIMIT,
  EMAIL_BULK_RECIPIENT_STATUS,
  EMAIL_BULK_SUPPRESSION_REASON,
} from "@/constants/emailBulk";
import { emailAccounts } from "./emailAccounts";
import { users } from "./identity";

export const emailBulkCampaignStatus = pgEnum(
  "email_bulk_campaign_status",
  EMAIL_BULK_CAMPAIGN_STATUS,
);
export const emailBulkRecipientStatus = pgEnum(
  "email_bulk_recipient_status",
  EMAIL_BULK_RECIPIENT_STATUS,
);
export const emailBulkSuppressionReason = pgEnum(
  "email_bulk_suppression_reason",
  EMAIL_BULK_SUPPRESSION_REASON,
);

export interface EmailBulkExcluded {
  noEmail: number;
  invalid: number;
  duplicate: number;
  suppressed: number;
  contacted: number;
}

export const emailBulkCampaigns = pgTable(
  "email_bulk_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => emailAccounts.id, { onDelete: "cascade" }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    templateId: uuid("template_id").notNull(),
    subject: text("subject").notNull(),
    bodyHtml: text("body_html").notNull(),
    signatureHtml: text("signature_html").notNull().default(""),
    status: emailBulkCampaignStatus("status").notNull().default("draft"),
    intervalMinSeconds: integer("interval_min_seconds").notNull(),
    intervalMaxSeconds: integer("interval_max_seconds").notNull(),
    dailyLimit: integer("daily_limit").notNull(),
    windowStartHour: integer("window_start_hour").notNull(),
    windowEndHour: integer("window_end_hour").notNull(),
    excluded: jsonb("excluded").$type<EmailBulkExcluded>().notNull(),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    nextSendAt: timestamp("next_send_at", { withTimezone: true }),
    lastNote: text("last_note"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("email_bulk_campaigns_account_idx").on(t.accountId, t.status),
    index("email_bulk_campaigns_template_idx").on(t.templateId),
    check(
      "email_bulk_daily_limit_ck",
      sql`${t.dailyLimit} BETWEEN 1 AND ${sql.raw(String(EMAIL_BULK_MAX_DAILY_LIMIT))}`,
    ),
  ],
);

export const emailBulkRecipients = pgTable(
  "email_bulk_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => emailBulkCampaigns.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    personId: uuid("person_id").notNull(),
    dealId: uuid("deal_id").notNull(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    status: emailBulkRecipientStatus("status").notNull().default("pending"),
    deliveryUncertain: boolean("delivery_uncertain").notNull().default(false),
    error: text("error"),
    idempotencyKey: uuid("idempotency_key").notNull().defaultRandom(),
    unsubscribeToken: text("unsubscribe_token").notNull(),
    messageId: uuid("message_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("email_bulk_recipients_campaign_email_uq").on(t.campaignId, t.email),
    uniqueIndex("email_bulk_recipients_token_uq").on(t.unsubscribeToken),
    index("email_bulk_recipients_queue_idx").on(t.campaignId, t.status, t.position),
    index("email_bulk_recipients_email_idx").on(t.email, t.status),
    index("email_bulk_recipients_attempted_idx").on(t.attemptedAt),
  ],
);

export const emailBulkSuppressions = pgTable("email_bulk_suppressions", {
  email: text("email").primaryKey(),
  reason: emailBulkSuppressionReason("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
