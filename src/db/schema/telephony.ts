import { customType, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { activities } from "./activities";
import { deals } from "./deals";
import { users } from "./identity";
import { persons } from "./persons";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const telephonyAccounts = pgTable("telephony_accounts", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenEnc: bytea("token_enc").notNull(),
  apiUserId: text("api_user_id").notNull().unique(),
  apiName: text("api_name").notNull(),
  apiEmail: text("api_email").notNull(),
  extension: text("extension").notNull(),
  integrationId: integer("integration_id").notNull(),
  webhookSecret: text("webhook_secret").notNull(),
  tokenInvalidAt: timestamp("token_invalid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const telephonyCalls = pgTable(
  "telephony_calls",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    personId: uuid("person_id").references(() => persons.id, { onDelete: "set null" }),
    dealId: uuid("deal_id").references(() => deals.id, { onDelete: "set null" }),
    activityId: uuid("activity_id").references(() => activities.id, { onDelete: "set null" }),
    number: text("number").notNull(),
    externalCallId: text("external_call_id"),
    status: text("status", { enum: ["requested", "placed", "unconfirmed", "failed", "finished"] })
      .notNull()
      .default("requested"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("telephony_calls_user_idx").on(t.userId, t.createdAt.desc())],
);
