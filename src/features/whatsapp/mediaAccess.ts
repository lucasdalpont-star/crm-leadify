import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { memberOf } from "./access";

export interface MediaTarget {
  key: string;
  mime: string;
  name: string | null;
  type: string;
}

const FALLBACK_MIME = "application/octet-stream";

export async function resolveMediaForActor(
  db: Db,
  args: { actorId: string; messageId: string },
  signal: AbortSignal,
): Promise<MediaTarget | null> {
  signal.throwIfAborted();
  const rows = await db.execute(sql`SELECT m.media_key, m.media_mime, m.media_name, m.type
    FROM whatsapp_messages m JOIN whatsapp_conversations c ON c.id = m.conversation_id
    WHERE m.id = ${args.messageId}::uuid AND m.media_key IS NOT NULL
      AND m.deleted_at IS NULL
      AND ${memberOf(args.actorId, sql`c.account_id`)}`);
  signal.throwIfAborted();
  const row = rows.rows[0] as
    | { media_key: string; media_mime: string | null; media_name: string | null; type: string }
    | undefined;
  return row === undefined
    ? null
    : {
        key: row.media_key,
        mime: row.media_mime ?? FALLBACK_MIME,
        name: row.media_name,
        type: row.type,
      };
}
