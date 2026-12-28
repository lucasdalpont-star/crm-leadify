const PERMANENT_STATUS = /(^|[^\d.])5\.\d{1,3}\.\d{1,3}([^\d]|$)|(^|\s)55[013][\s-]/m;
const ADDRESS = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

export const BOUNCE_SENDER_SQL_PATTERN = "^(mailer-daemon|postmaster)@";

export function bouncedAddresses(body: string): string[] {
  if (!PERMANENT_STATUS.test(body)) return [];
  return [...new Set((body.match(ADDRESS) ?? []).map((a) => a.toLowerCase()))];
}
