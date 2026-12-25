/**
 * GET /api/popular?from=MNL&month=2026-03
 * → FaresResponse: the cheapest recent fare to each popular destination from a city.
 * Used for the home-screen deals and by the trip planner.
 */
import { normaliseFares } from '../../src/lib/normalise';
import { samplePopular } from '../../src/lib/sample';
import type { FaresResponse } from '../../src/lib/types';
import { isMonth, todayPH } from '../../src/lib/dates';
import { CODE, Ctx, UNAVAILABLE, json, live, now, param, tp } from './_tp';

export async function onRequestGet(ctx: Ctx): Promise<Response> {
  const url = new URL(ctx.request.url);
  const from = param(url, 'from', CODE);
  const month = url.searchParams.get('month') ?? '';
  if (!from) return json({ error: 'Send from (3-letter code).' }, 400);
  const m = isMonth(month) ? month : todayPH().slice(0, 7);

  // Sample prices after a failure aren't cached, so the next look can get real ones.
  const sample = (error?: string) => json({ fares: samplePopular(from, m), sample: true, checkedAt: now(), error } satisfies FaresResponse, 200, error ? 0 : 600);
  if (!live(ctx.env)) return sample();
  try {
    // Cheapest fares from this city to anywhere for the month, one per destination.
    let { data, at } = await tp(ctx, '/aviasales/v3/prices_for_dates', { origin: from, departure_at: m, one_way: true, sorting: 'price', unique: true, limit: 60, page: 1 });
    let fares = normaliseFares(data, { from });
    if (!fares.length) {
      // This list ignores the month, so drop what leaves in another one.
      ({ data, at } = await tp(ctx, '/v1/city-directions', { origin: from }));
      fares = normaliseFares(data, { from }).filter((f) => f.departAt.startsWith(m));
    }
    const seen = new Set<string>();
    fares = fares.sort((a, b) => a.price - b.price).filter((f) => f.to !== from && !seen.has(f.to) && seen.add(f.to));
    return json({ fares, sample: false, checkedAt: at } satisfies FaresResponse, 200, 600);
  } catch {
    return sample(UNAVAILABLE);
  }
}
