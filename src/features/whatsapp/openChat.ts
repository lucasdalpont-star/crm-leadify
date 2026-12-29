import { sql } from "drizzle-orm";
import type { AppError } from "@/constants/errorIds";
import { WHATSAPP_BRAZIL_DDI } from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import type { PermSetUser } from "@/features/permissions/effective";
import { ok, type Result } from "@/types/result";
import { ensureConversation, findConversationsByPhone } from "./conversations";
import { linkWhatsAppDeal, linkWhatsAppPerson } from "./funnelLinks";
import { digitsOnly } from "./phone";
import { listWhatsAppAccountsForActor } from "./reads";
import type { OpenWhatsAppChatInput, OpenWhatsAppChatResult } from "./types";

const NATIONAL_LENGTHS = [10, 11];
const LEADING_ZEROS = /^0+/;

export function dialablePhone(raw: string): string | null {
  const digits = digitsOnly(raw).replace(LEADING_ZEROS, "");
  if (digits.length < Math.min(...NATIONAL_LENGTHS)) return null;
  const national = !raw.trim().startsWith("+") && NATIONAL_LENGTHS.includes(digits.length);
  return national ? `${WHATSAPP_BRAZIL_DDI}${digits}` : digits;
}

async function linkIfEmpty(
  db: Db,
  actor: PermSetUser,
  args: { conversationId: string; personId: string; dealId: string | null },
  signal: AbortSignal,
): Promise<void> {
  const rows = await db.execute(sql`SELECT person_id, deal_id FROM whatsapp_conversations
    WHERE id = ${args.conversationId}::uuid`);
  signal.throwIfAborted();
  const row = rows.rows[0] as { person_id: string | null; deal_id: string | null } | undefined;
  if (row === undefined) return;
  const { conversationId, personId, dealId } = args;
  if (row.person_id === null)
    await linkWhatsAppPerson(db, actor, { conversationId, personId }, signal);
  if (row.deal_id === null && dealId !== null)
    await linkWhatsAppDeal(db, actor, { conversationId, dealId }, signal);
}

export async function openWhatsAppChat(
  db: Db,
  actor: PermSetUser,
  input: OpenWhatsAppChatInput,
  signal: AbortSignal,
): Promise<Result<OpenWhatsAppChatResult, AppError>> {
  const phone = dialablePhone(input.phone);
  if (phone === null) return ok({ kind: "invalidPhone" });
  const mine = await listWhatsAppAccountsForActor(db, actor.id, signal);
  const connected = mine.filter((a) => a.status === "connected");
  const usable = connected.length > 0 ? connected : mine;
  const scope =
    input.accountId === undefined ? usable : usable.filter((a) => a.id === input.accountId);
  const [existing] = await findConversationsByPhone(
    db,
    scope.map((a) => a.id),
    phone,
    signal,
  );
  let target = existing;
  if (target === undefined) {
    const [account, ...others] = scope.filter((a) => a.status === "connected");
    if (account === undefined) return ok({ kind: "noAccount" });
    if (others.length > 0)
      return ok({
        kind: "choose",
        accounts: connected.map((a) => ({ id: a.id, displayName: a.displayName })),
      });
    const id = await ensureConversation(db, { accountId: account.id, phone, name: null }, signal);
    target = { id, accountId: account.id, remoteJid: "" };
  }
  await linkIfEmpty(
    db,
    actor,
    { conversationId: target.id, personId: input.personId, dealId: input.dealId },
    signal,
  );
  return ok({ kind: "open", accountId: target.accountId, conversationId: target.id });
}
