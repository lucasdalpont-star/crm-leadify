import { and, eq, isNull } from "drizzle-orm";
import { deals } from "@/db/schema/deals";
import { persons } from "@/db/schema/persons";
import { findPersonsByPhone } from "@/features/whatsapp/linking";
import type { DbOrTx } from "@/server/realtime/channelVersions";

const liveDealFilters = [isNull(deals.deletedAt), isNull(deals.archivedAt)];

export async function liveDeal(tx: DbOrTx, dealId: string | null): Promise<string | null> {
  if (dealId === null) return null;
  const [row] = await tx
    .select({ id: deals.id })
    .from(deals)
    .where(and(eq(deals.id, dealId), ...liveDealFilters));
  return row?.id ?? null;
}

export async function livePerson(tx: DbOrTx, personId: string | null) {
  if (personId === null) return null;
  const [row] = await tx
    .select({ id: persons.id, name: persons.name, orgId: persons.orgId })
    .from(persons)
    .where(and(eq(persons.id, personId), isNull(persons.deletedAt)));
  return row ?? null;
}

export async function matchByNumber(
  tx: DbOrTx,
  number: string,
  signal: AbortSignal,
): Promise<{ personId: string | null; dealId: string | null }> {
  const [person, another] = await findPersonsByPhone(tx, number, signal);
  if (person === undefined || another !== undefined) return { personId: null, dealId: null };
  const [deal, anotherDeal] = await tx
    .select({ id: deals.id })
    .from(deals)
    .where(and(eq(deals.personId, person.id), eq(deals.status, "open"), ...liveDealFilters))
    .limit(2);
  signal.throwIfAborted();
  const single = anotherDeal === undefined ? (deal?.id ?? null) : null;
  return { personId: person.id, dealId: single };
}
