/**
 * Calendar dates as strings (YYYY-MM-DD days, YYYY-MM months), on Philippine time.
 * No app imports here: the /api functions use this file too.
 */

export const isMonth = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** A real calendar day: 2027-02-29 and 2027-13-01 are not. */
export function isDay(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !isMonth(v.slice(0, 7))) return false;
  const [y, m, d] = v.split('-').map(Number);
  return d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Today in Manila. The Philippines has no daylight saving, so it is always UTC+8. */
export const todayPH = (now = Date.now()) => new Date(now + 8 * 3600_000).toISOString().slice(0, 10);

/** The next n months as YYYY-MM, starting with this one. */
export function nextMonths(n: number, now = Date.now()): string[] {
  const [y, m] = todayPH(now).split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7));
}

/**
 * Whether a return is certainly before the departure. Either can be a whole month,
 * so only the part both have is compared: leaving on March 14 and returning "any
 * day in March" is fine.
 */
export function returnsBefore(ret: string, depart: string): boolean {
  const n = Math.min(ret.length, depart.length);
  return ret.slice(0, n) < depart.slice(0, n);
}
