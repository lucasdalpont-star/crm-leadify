CREATE TYPE "public"."email_bulk_campaign_status" AS ENUM('draft', 'sending', 'paused', 'completed', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."email_bulk_recipient_status" AS ENUM('pending', 'sending', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."email_bulk_suppression_reason" AS ENUM('unsubscribe', 'bounce');--> statement-breakpoint
CREATE TABLE "email_bulk_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"template_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"body_html" text NOT NULL,
	"signature_html" text DEFAULT '' NOT NULL,
	"status" "email_bulk_campaign_status" DEFAULT 'draft' NOT NULL,
	"interval_min_seconds" integer NOT NULL,
	"interval_max_seconds" integer NOT NULL,
	"daily_limit" integer NOT NULL,
	"window_start_hour" integer NOT NULL,
	"window_end_hour" integer NOT NULL,
	"excluded" jsonb NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"next_send_at" timestamp with time zone,
	"last_note" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_bulk_daily_limit_ck" CHECK ("email_bulk_campaigns"."daily_limit" BETWEEN 1 AND 100)
);
--> statement-breakpoint
CREATE TABLE "email_bulk_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"person_id" uuid NOT NULL,
	"deal_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"status" "email_bulk_recipient_status" DEFAULT 'pending' NOT NULL,
	"delivery_uncertain" boolean DEFAULT false NOT NULL,
	"error" text,
	"idempotency_key" uuid DEFAULT gen_random_uuid() NOT NULL,
	"unsubscribe_token" text NOT NULL,
	"message_id" uuid,
	"claimed_at" timestamp with time zone,
	"attempted_at" timestamp with time zone,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "email_bulk_suppressions" (
	"email" text PRIMARY KEY NOT NULL,
	"reason" "email_bulk_suppression_reason" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_bulk_campaigns" ADD CONSTRAINT "email_bulk_campaigns_account_id_email_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."email_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_bulk_campaigns" ADD CONSTRAINT "email_bulk_campaigns_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_bulk_recipients" ADD CONSTRAINT "email_bulk_recipients_campaign_id_email_bulk_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."email_bulk_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_bulk_campaigns_account_idx" ON "email_bulk_campaigns" USING btree ("account_id","status");--> statement-breakpoint
CREATE INDEX "email_bulk_campaigns_template_idx" ON "email_bulk_campaigns" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "email_bulk_recipients_campaign_email_uq" ON "email_bulk_recipients" USING btree ("campaign_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "email_bulk_recipients_token_uq" ON "email_bulk_recipients" USING btree ("unsubscribe_token");--> statement-breakpoint
CREATE INDEX "email_bulk_recipients_queue_idx" ON "email_bulk_recipients" USING btree ("campaign_id","status","position");--> statement-breakpoint
CREATE INDEX "email_bulk_recipients_email_idx" ON "email_bulk_recipients" USING btree ("email","status");--> statement-breakpoint
CREATE INDEX "email_bulk_recipients_attempted_idx" ON "email_bulk_recipients" USING btree ("attempted_at");