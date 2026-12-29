ALTER TABLE "whatsapp_messages" ADD COLUMN "media_sha256" text;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD COLUMN "sticker_favorited_at" timestamp with time zone;