import type { CallDirection } from "./callActivity";
import { EXTENSION_MAX_DIGITS } from "./constants";
import { toDialNumber } from "./phone";
import type { ListedCall } from "./schemas";

export interface CallOwner {
  extension: string;
  apiEmail: string;
}

export interface OwnCall {
  direction: CallDirection;
  number: string;
}

function isExtension(value: string): boolean {
  return value.replace(/\D/g, "").length <= EXTENSION_MAX_DIGITS;
}

function side(direction: CallDirection, other: string): OwnCall {
  return { direction, number: toDialNumber(other) ?? other };
}

export function ownCall(call: ListedCall, owner: CallOwner): OwnCall | null {
  if (call.from === owner.extension) return side("outbound", call.to);
  if (call.to === owner.extension) return side("inbound", call.from);
  if (call.email.toLowerCase() !== owner.apiEmail.toLowerCase()) return null;
  const inbound = call.call_type.toLowerCase().startsWith("in");
  const mine = inbound ? call.to : call.from;
  if (isExtension(mine)) return null;
  return inbound ? side("inbound", call.from) : side("outbound", call.to);
}

export function hasEnded(call: ListedCall): boolean {
  return call.ended_at !== null || call.hangup_cause !== "";
}
