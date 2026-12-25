// The app's side of /api: what it asks for, and what it shows when the answer doesn't come.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCalendar, fetchFares, fetchPopular } from '../src/lib/api';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const q = { from: 'MNL', to: 'TYO', depart: '2027-04-14', pax: { adults: 1, kids: 0, infants: 0 } };
const reply = (body: unknown, init?: ResponseInit) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...init })));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2027-03-10T02:00:00Z'), toFake: ['Date'] });
});

describe('api', () => {
  it('asks its own site, leaving out what was not chosen', async () => {
    reply({ fares: [], sample: false, checkedAt: '2027-03-10T01:00:00Z' });
    expect(await fetchFares(q)).toMatchObject({ fares: [], sample: false });
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/fares?from=MNL&to=TYO&depart=2027-04-14');
  });
  it.each([
    ['an error', () => reply({ error: 'x' }, { status: 500 })],
    ['a web page instead of an answer', () => reply('<html>', { headers: { 'content-type': 'text/html' } })],
    ['no connection', () => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))))],
  ])('falls back to labeled samples on %s', async (_, set) => {
    set();
    expect((await fetchFares(q)).sample).toBe(true);
    expect((await fetchCalendar('MNL', 'TYO', '2027-04')).sample).toBe(true);
    expect((await fetchPopular('MNL', '2027-04')).sample).toBe(true);
  });
  it('drops calendar days that have passed in Manila', async () => {
    reply({ days: ['2027-03-09', '2027-03-10', '2027-03-11'].map((date) => ({ date, price: 1000, airline: '5J', stops: 0 })), sample: false, checkedAt: '2027-03-10T01:00:00Z' });
    expect((await fetchCalendar('MNL', 'TYO', '2027-03')).days.map((d) => d.date)).toEqual(['2027-03-10', '2027-03-11']);
  });
});
