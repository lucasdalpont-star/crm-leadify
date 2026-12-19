CREATE TYPE "public"."whatsapp_bulk_campaign_status" AS ENUM('draft', 'sending', 'paused', 'completed', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_bulk_recipient_status" AS ENUM('pending', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TABLE "whatsapp_bulk_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"message_template" text NOT NULL,
	"status" "whatsapp_bulk_campaign_status" DEFAULT 'draft' NOT NULL,
	"interval_min_seconds" integer NOT NULL,
	"interval_max_seconds" integer NOT NULL,
	"daily_limit" integer NOT NULL,
	"window_start_hour" integer NOT NULL,
	"window_end_hour" integer NOT NULL,
	"invalid_count" integer DEFAULT 0 NOT NULL,
	"duplicate_count" integer DEFAULT 0 NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"next_send_at" timestamp with time zone,
	"last_note" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "whatsapp_bulk_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"phone" text NOT NULL,
	"phone_key" text NOT NULL,
	"name" text,
	"variables" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "whatsapp_bulk_recipient_status" DEFAULT 'pending' NOT NULL,
	"error" text,
	"message_id" uuid,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "whatsapp_optouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_key" text NOT NULL,
	"phone" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "whatsapp_bulk_campaigns" ADD CONSTRAINT "whatsapp_bulk_campaigns_account_id_whatsapp_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."whatsapp_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_bulk_campaigns" ADD CONSTRAINT "whatsapp_bulk_campaigns_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_bulk_recipients" ADD CONSTRAINT "whatsapp_bulk_recipients_campaign_id_whatsapp_bulk_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."whatsapp_bulk_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "whatsapp_bulk_campaigns_account_idx" ON "whatsapp_bulk_campaigns" USING btree ("account_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "whatsapp_bulk_campaigns_status_idx" ON "whatsapp_bulk_campaigns" USING btree ("status");--> statement-breakpoint
CREATE INDEX "whatsapp_bulk_recipients_queue_idx" ON "whatsapp_bulk_recipients" USING btree ("campaign_id","status","position");--> statement-breakpoint
CREATE INDEX "whatsapp_bulk_recipients_phone_key_idx" ON "whatsapp_bulk_recipients" USING btree ("phone_key","status");--> statement-breakpoint
CREATE INDEX "whatsapp_bulk_recipients_sent_idx" ON "whatsapp_bulk_recipients" USING btree ("sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_optouts_phone_key_uq" ON "whatsapp_optouts" USING btree ("phone_key");