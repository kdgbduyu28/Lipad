/**
 * Shared helpers for the /api functions: call the Travelpayouts Data API with
 * the secret token, cache answers for two hours, and answer JSON.
 *
 * Secrets (Cloudflare Pages → Settings → Variables and secrets):
 *   TP_TOKEN   Travelpayouts API token (Profile → API token)
 *   TP_MARKER  Travelpayouts partner marker (affiliate ID), used in booking links
 *   TP_TRIP_PROGRAM  Travelpayouts program ID for Trip.com, once approved (optional)
 * Without TP_TOKEN every endpoint answers labeled sample data.
 */

import { isDay, isMonth } from '../../src/lib/dates';

export type Env = { TP_TOKEN?: string; TP_MARKER?: string; TP_TRIP_PROGRAM?: string };
export type Ctx = { request: Request; env: Env; waitUntil: (p: Promise<unknown>) => void };

const API = 'https://api.travelpayouts.com';
const TTL = 2 * 60 * 60;
const TIMEOUT = 8000;

/** All a visitor is told when the price service fails; its own words stay on the server. */
export const UNAVAILABLE = 'Price service unavailable';

export const json = (body: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    },
  });

export const CODE = /^[A-Z]{3}$/;

export function param(url: URL, name: string, re?: RegExp): string | undefined {
  const v = url.searchParams.get(name)?.trim().toUpperCase();
  if (!v) return undefined;
  return !re || re.test(v) ? v : undefined;
}

/** A month or day that exists: undefined when left out, null when it makes no sense. */
export function dateParam(url: URL, name: string): string | null | undefined {
  const v = url.searchParams.get(name)?.trim();
  if (!v) return undefined;
  return isDay(v) || isMonth(v) ? v : null;
}

/** What Travelpayouts answered, and when it did (up to two hours ago when cached). */
export type Answer = { data: unknown; at: string };

/**
 * GET a Travelpayouts path, cached at the edge for two hours by full URL.
 * Throws on network errors, slow or non-2xx answers so callers can fall back.
 * A broken cache only means asking again.
 */
export async function tp(ctx: Ctx, path: string, query: Record<string, string | number | boolean | undefined>): Promise<Answer> {
  const url = new URL(path, API);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  url.searchParams.set('currency', 'php');

  // The cache key never contains the token.
  const key = new Request(`https://lipad-cache.internal/v2${url.pathname}${url.search}`);
  const cache = (globalThis as unknown as { caches?: { default: Cache } }).caches?.default;
  const saved = await cache
    ?.match(key)
    .then((hit) => hit?.json() as Promise<Answer> | undefined)
    .catch(() => undefined);
  if (saved?.at) return saved;

  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(TIMEOUT), headers: { 'X-Access-Token': ctx.env.TP_TOKEN ?? '', 'Accept-Encoding': 'gzip' } });
  if (!res.ok) throw new Error(`Travelpayouts answered ${res.status}`);
  const body = (await res.json()) as { success?: boolean; data?: unknown };
  if (body.success === false) throw new Error('Travelpayouts refused the request');
  const answer: Answer = { data: body.data ?? [], at: now() };
  if (cache) {
    const copy = new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${TTL}` } });
    ctx.waitUntil(cache.put(key, copy).catch(() => {}));
  }
  return answer;
}

export const live = (env: Env) => !!env.TP_TOKEN;
export const now = () => new Date().toISOString();
