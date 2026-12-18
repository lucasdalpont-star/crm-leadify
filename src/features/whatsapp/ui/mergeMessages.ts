import type { WhatsAppMessageRow } from "../types";

export function mergeMessages(
  older: readonly WhatsAppMessageRow[],
  latest: readonly WhatsAppMessageRow[],
): WhatsAppMessageRow[] {
  const byId = new Map<string, WhatsAppMessageRow>();
  for (const message of older) byId.set(message.id, message);
  for (const message of latest) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) =>
    a.sentAt === b.sentAt ? (a.id < b.id ? -1 : 1) : a.sentAt < b.sentAt ? -1 : 1,
  );
}
