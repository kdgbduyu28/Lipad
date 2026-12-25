// The /api Pages Functions, with Travelpayouts and Cloudflare's edge cache played by the test.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ctx, Env } from '../functions/api/_tp';
import { onRequestGet as calendar } from '../functions/api/calendar';
import { onRequestGet as config } from '../functions/api/config';
import { onRequestGet as fares } from '../functions/api/fares';
import { onRequestGet as popular } from '../functions/api/popular';
import type { CalendarResponse, FaresResponse } from '../src/lib/types';

const TOKEN = 'made-up-token-for-tests';
const NOW = '2027-03-10T02:00:00.000Z'; // 10 am in Manila
const LIVE: Env = { TP_TOKEN: TOKEN, TP_MARKER: '12345' };

type Handler = (ctx: Ctx) => Response | Promise<Response>;

/** Ask one endpoint, and wait for what it does after answering (saving to the cache). */
async function get(handler: Handler, query: string, env: Env = LIVE) {
  const later: Promise<unknown>[] = [];
  const res = await handler({ request: new Request(`https://lipad.test/api/x?${query}`), env, waitUntil: (p) => void later.push(p) });
  await Promise.all(later);
  const text = await res.text();
  expect(text + JSON.stringify([...res.headers]), 'the token must stay on the server').not.toContain(TOKEN);
  return { status: res.status, cache: res.headers.get('cache-control'), text, body: JSON.parse(text) };
}

const row = (o: Record<string, unknown> = {}) => ({
  origin: 'MNL', destination: 'TYO', origin_airport: 'MNL', destination_airport: 'NRT', price: 8450, airline: '5J', flight_number: 5054,
  departure_at: '2027-04-14T06:45:00+08:00', transfers: 0, duration: 270, ...o,
});
const answer = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, data }), { status });

/** Stand in for Travelpayouts. */
function upstream(reply: (url: URL) => Response | Promise<Response>) {
  const spy = vi.fn(async (input: string, _init?: RequestInit) => reply(new URL(input)));
  vi.stubGlobal('fetch', spy);
  return spy;
}

/** Stand in for Cloudflare's edge cache. */
function edgeCache() {
  const kept = new Map<string, string>();
  const headers = new Map<string, string | null>();
  vi.stubGlobal('caches', {
    default: {
      match: async (key: Request) => (kept.has(key.url) ? new Response(kept.get(key.url)) : undefined),
      put: async (key: Request, res: Response) => {
        headers.set(key.url, res.headers.get('cache-control'));
        kept.set(key.url, await res.text());
      },
    },
  });
  return { kept, headers };
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse(NOW), toFake: ['Date'] });
});

describe('what they accept', () => {
  it.each([
    ['nothing', ''],
    ['no destination', 'from=MNL&depart=2027-04'],
    ['a code that is not three letters', 'from=MNLA&to=TYO&depart=2027-04'],
    ['the same place twice', 'from=MNL&to=mnl&depart=2027-04'],
    ['no date', 'from=MNL&to=TYO'],
    ['month 13', 'from=MNL&to=TYO&depart=2027-13'],
    ['February 30', 'from=MNL&to=TYO&depart=2027-02-30'],
    ['a return that is not a date', 'from=MNL&to=TYO&depart=2027-04&ret=later'],
    ['a return before the departure', 'from=MNL&to=TYO&depart=2027-04-14&ret=2027-04-13'],
  ])('/api/fares refuses %s without asking Travelpayouts', async (_, query) => {
    const res = await get(fares, query);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect(res.cache).toBe('no-store');
  });
  it.each(['from=MNL&to=TYO', 'from=MNL&to=TYO&month=2027-00', 'from=MNL&to=TYO&month=2027-04-14', 'from=MNL&to=MNL&month=2027-04', 'to=TYO&month=2027-04'])(
    '/api/calendar refuses %s',
    async (query) => expect((await get(calendar, query)).status).toBe(400),
  );
  it('/api/popular needs a city', async () => {
    expect((await get(popular, 'month=2027-04')).status).toBe(400);
  });
  it('takes lower-case codes and a whole month as the return', async () => {
    const ask = upstream(() => answer([row()]));
    expect((await get(fares, 'from=mnl&to=tyo&depart=2027-04-14&ret=2027-04')).status).toBe(200);
    const url = new URL(ask.mock.calls[0][0]);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ origin: 'MNL', destination: 'TYO', departure_at: '2027-04-14', return_at: '2027-04', one_way: 'false', currency: 'php' });
  });
});

describe('without a token', () => {
  it('answers labeled samples and never calls out', async () => {
    const a = await get(fares, 'from=MNL&to=TYO&depart=2027-04', {});
    const b = await get(calendar, 'from=MNL&to=TYO&month=2027-04', {});
    const c = await get(popular, 'from=MNL&month=2027-04', {});
    for (const r of [a, b, c]) expect(r).toMatchObject({ status: 200, cache: 'public, max-age=600', body: { sample: true, checkedAt: NOW } });
    expect(a.body.fares.length).toBeGreaterThan(0);
    expect(b.body.days.length).toBe(30);
    expect(c.body.fares.length).toBeGreaterThan(10);
    expect(a.body.error).toBeUndefined();
  });
  it('uses the month it is in Manila when none is given', async () => {
    vi.setSystemTime(Date.parse('2027-03-31T17:00:00Z')); // already April 1 in Manila
    const { body } = await get(popular, 'from=MNL', {});
    expect((body as FaresResponse).fares.every((f) => f.departAt.startsWith('2027-04'))).toBe(true);
  });
});

describe('with a token', () => {
  it('answers real fares, and sends the token only as a header', async () => {
    const ask = upstream(() => answer([row(), row({ price: 0 })]));
    const { body, cache } = await get(fares, 'from=MNL&to=TYO&depart=2027-04&direct=1');
    expect(body).toMatchObject({ sample: false, checkedAt: NOW, fares: [{ price: 8450, flight: '5J 5054', toAirport: 'NRT' }] });
    expect(body.fares).toHaveLength(1);
    expect(cache).toBe('public, max-age=600');
    const [url, init] = ask.mock.calls[0];
    expect(url).toContain('https://api.travelpayouts.com/aviasales/v3/prices_for_dates?');
    expect(url).toContain('direct=true');
    expect(url).not.toContain(TOKEN);
    expect(new Headers(init!.headers).get('x-access-token')).toBe(TOKEN);
    expect(init!.signal, 'gives up on a slow answer').toBeInstanceOf(AbortSignal);
  });
  it('an empty answer is no fares, not samples', async () => {
    upstream(() => answer([]));
    expect((await get(fares, 'from=MNL&to=TYO&depart=2027-04')).body).toMatchObject({ sample: false, fares: [] });
    expect((await get(calendar, 'from=MNL&to=TYO&month=2027-04')).body).toMatchObject({ sample: false, days: [] });
  });
  it('/api/calendar keeps the cheapest fare of each day', async () => {
    upstream(() => answer({ '2027-04-14': row(), '2027-04-15': row({ price: 7000, departure_at: '2027-04-15T06:45:00+08:00' }), other: row({ price: 8000 }) }));
    const { body } = await get(calendar, 'from=MNL&to=TYO&month=2027-04');
    expect((body as CalendarResponse).days.map((d) => [d.date, d.price])).toEqual([['2027-04-14', 8000], ['2027-04-15', 7000]]);
  });
  it('/api/popular lists each place once, at its lowest price, without the city itself', async () => {
    upstream(() => answer([row({ price: 9000 }), row(), row({ destination: 'CEB', price: 1500 }), row({ destination: 'MNL', price: 100 })]));
    const { body } = await get(popular, 'from=MNL&month=2027-04');
    expect((body as FaresResponse).fares.map((f) => [f.to, f.price])).toEqual([['CEB', 1500], ['TYO', 8450]]);
  });
  it('/api/popular falls back to city directions, for the month asked for only', async () => {
    const ask = upstream((url) =>
      url.pathname === '/v1/city-directions' ? answer({ TYO: row({ return_at: '2027-04-20T10:00:00+09:00' }), CEB: row({ destination: 'CEB', departure_at: '2027-06-01T06:00:00+08:00' }) }) : answer([]),
    );
    const { body } = await get(popular, 'from=MNL&month=2027-04');
    expect(ask).toHaveBeenCalledTimes(2);
    expect((body as FaresResponse).fares.map((f) => f.to)).toEqual(['TYO']);
  });
});

describe('the edge cache', () => {
  const query = 'from=MNL&to=TYO&depart=2027-04';

  it('asks Travelpayouts once, and keeps telling how old the prices are', async () => {
    const { kept, headers } = edgeCache();
    const ask = upstream(() => answer([row()]));
    const first = await get(fares, query);
    vi.setSystemTime(Date.parse('2027-03-10T03:30:00Z'));
    const second = await get(fares, query);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(second.body).toEqual(first.body);
    expect(second.body.checkedAt).toBe(NOW);
    expect([...headers.values()]).toEqual(['public, max-age=7200']);
    expect(JSON.stringify([...kept])).not.toContain(TOKEN);
  });
  it('keeps different searches apart', async () => {
    edgeCache();
    const ask = upstream(() => answer([row()]));
    for (const q of [query, `${query}-14`, `${query}&direct=1`, `${query}&ret=2027-04`]) await get(fares, q);
    expect(ask).toHaveBeenCalledTimes(4);
  });
  it('does not keep failures', async () => {
    const { kept } = edgeCache();
    upstream(() => answer(null, 500));
    await get(fares, query);
    expect(kept.size).toBe(0);
    upstream(() => answer([row()]));
    expect((await get(fares, query)).body.sample).toBe(false);
  });
  it('asks again when the cache is broken', async () => {
    const broken = () => Promise.reject(new Error('cache down'));
    vi.stubGlobal('caches', { default: { match: broken, put: broken } });
    upstream(() => answer([row()]));
    expect((await get(fares, query)).body.sample).toBe(false);
  });
});

describe('when Travelpayouts fails', () => {
  const failures: [string, () => Response | Promise<Response>][] = [
    ['is unreachable', () => Promise.reject(new Error(`connect failed for ${TOKEN}`))],
    ['answers 401', () => new Response(`bad token ${TOKEN}`, { status: 401 })],
    ['answers 500', () => new Response('oops', { status: 500 })],
    ['refuses the request', () => new Response(JSON.stringify({ success: false, error: `Invalid token ${TOKEN}` }))],
    ['answers something that is not JSON', () => new Response('<html>')],
    ['answers null', () => new Response('null')],
  ];
  it.each(failures)('%s: labeled samples, no details, nothing cached', async (_, reply) => {
    upstream(reply);
    for (const [handler, query] of [
      [fares, 'from=MNL&to=TYO&depart=2027-04'],
      [calendar, 'from=MNL&to=TYO&month=2027-04'],
      [popular, 'from=MNL&month=2027-04'],
    ] as [Handler, string][]) {
      const res = await get(handler, query); // get() checks the token is nowhere in the answer
      expect(res).toMatchObject({ status: 200, cache: 'no-store', body: { sample: true } });
      expect(res.body.error ?? 'Price service unavailable').toBe('Price service unavailable');
    }
  });
});

describe('/api/config', () => {
  it('says whether prices are live and gives the public marker, never the token', async () => {
    expect((await get(config, '')).body).toEqual({ live: true, marker: '12345', tripProgram: '' });
    expect((await get(config, '', {})).body).toEqual({ live: false, marker: '', tripProgram: '' });
  });
});
