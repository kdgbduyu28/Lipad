import type { SearchQuery } from './types';

export type Saved = {
  id: string;
  q: SearchQuery;
  /** Cheapest price when saved / last checked, for the price-watch arrow. */
  lastPrice?: number;
  /** The real price before that one. Only set when both are real fares. */
  prevPrice?: number;
  checkedAt?: string;
  /** True when lastPrice is a sample, not a fare anyone can book. */
  sample?: boolean;
};

export const savedId = (q: SearchQuery) =>
  `${q.from}-${q.to}-${q.depart}-${q.ret ?? ''}-${q.pax.adults}${q.pax.kids}${q.pax.infants}${q.directOnly ? '-direct' : ''}`;

/**
 * A saved search after a new check. A sample never replaces a real price, and the
 * price change is only worked out between two real ones.
 */
export function checked(s: Saved, price: number, checkedAt: string, sample: boolean): Saved {
  const hadReal = s.lastPrice != null && s.sample === false;
  if (sample && hadReal) return s;
  return { ...s, prevPrice: hadReal ? s.lastPrice : undefined, lastPrice: price, checkedAt, sample };
}

/**
 * Searches saved before prices were marked as real or sample: nobody can tell which
 * theirs were, so the searches stay and the prices go until the next check.
 */
export const forgetPrices = (saved: Saved[]): Saved[] => saved.map(({ q }) => ({ id: savedId(q), q }));
