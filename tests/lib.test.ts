// Edge cases for the pure fare, planner, booking and normalise helpers (core.test.ts has the main paths).
import { describe, expect, it } from 'vitest';
import { airlineLogo, airlineName, aviasalesUrl, bookingOptions, tripUrl } from '../src/lib/booking';
import { airlinesIn, cheapest, filterFares, groupTotal, sortFares, travellers, validateSearch } from '../src/lib/fares';
import { normaliseFare, normaliseFares, toCalendar } from '../src/lib/normalise';
import { applyRoundTrips, dailyFor, planTrips, tripDates } from '../src/lib/planner';
import type { Fare, SearchQuery } from '../src/lib/types';

const fare = (o: Partial<Fare> = {}): Fare => ({
  from: 'MNL', to: 'TYO', fromAirport: 'MNL', toAirport: 'NRT', price: 9000, airline: '5J', departAt: '2027-03-14T06:45:00+08:00', stops: 0, minutes: 270, ...o,
});
const pax1 = { adults: 1, kids: 0, infants: 0 };

describe('fares', () => {
  it('breaks price ties on duration and does not reorder the input', () => {
    const slow = fare({ price: 5000, minutes: 400 });
    const fast = fare({ price: 5000, minutes: 200 });
    const list = [slow, fast];
    expect(sortFares(list, 'price')).toEqual([fast, slow]);
    expect(list).toEqual([slow, fast]);
  });
  it('puts fares without a duration last when sorting by duration', () => {
    const unknown = fare({ minutes: undefined, price: 100 });
    const known = fare({ minutes: 600, price: 9000 });
    expect(sortFares([unknown, known], 'duration')).toEqual([known, unknown]);
  });
  it('counts return-leg stops when sorting and filtering', () => {
    const direct = fare({ stops: 0, returnStops: 0, price: 9000 });
    const returnStop = fare({ stops: 0, returnStops: 1, price: 5000 });
    expect(sortFares([returnStop, direct], 'stops')[0]).toBe(direct);
    expect(filterFares([direct, returnStop], { maxStops: 0 })).toEqual([direct]);
  });
  it('keeps everything with no filters set', () => {
    const list = [fare(), fare({ airline: 'PR', stops: 2 })];
    expect(filterFares(list, {})).toEqual(list);
    expect(filterFares(list, { airlines: [] })).toEqual(list);
  });
  it('rounds group totals and counts travellers', () => {
    expect(groupTotal(1234, { adults: 1, kids: 0, infants: 1 })).toBe(1357);
    expect(travellers({ adults: 2, kids: 3, infants: 1 })).toBe(6);
  });
  it('finds the cheapest fare and the most common airlines', () => {
    expect(cheapest([])).toBeUndefined();
    const low = fare({ price: 3000 });
    expect(cheapest([fare({ price: 5000 }), low, fare({ price: 3000 })])).toBe(low);
    expect(airlinesIn([fare({ airline: 'PR' }), fare({ airline: '5J' }), fare({ airline: '5J' }), fare({ airline: '' })])).toEqual(['5J', 'PR']);
  });
  it('covers the remaining search checks', () => {
    const q: SearchQuery = { from: 'MNL', to: 'CEB', depart: '2027-03-14', pax: pax1 };
    const today = '2027-01-15';
    expect(validateSearch({ ...q, to: '' }, today)).toBe('Pick where you fly from and to.');
    expect(validateSearch({ ...q, depart: '' }, today)).toBe('Pick a departure date or month.');
    expect(validateSearch({ ...q, depart: '2026-12' }, today)).toBe('That month has passed.');
    expect(validateSearch({ ...q, depart: '2027-01' }, today)).toBeNull();
    expect(validateSearch({ ...q, pax: { adults: 0, kids: 1, infants: 0 } }, today)).toBe('At least one adult has to fly.');
    expect(validateSearch({ ...q, pax: { adults: 5, kids: 5, infants: 0 } }, today)).toBe('Up to 9 travelers per booking.');
  });
});

describe('normalise', () => {
  it('fills the route from the fallback and reads the alternate field names', () => {
    const f = normaliseFare({ value: '4200.6', depart_date: '2027-05-01', return_date: '2027-05-04', number_of_changes: 1 }, { from: 'MNL', to: 'CEB' });
    expect(f).toMatchObject({ from: 'MNL', to: 'CEB', fromAirport: 'MNL', toAirport: 'CEB', price: 4201, departAt: '2027-05-01', returnAt: '2027-05-04', stops: 1 });
    expect(f!.flight).toBeUndefined();
    expect(f!.minutes).toBeUndefined();
  });
  it('adds outbound and return durations when there is no total', () => {
    expect(normaliseFare({ origin: 'MNL', destination: 'CEB', price: 100, departure_at: '2027-05-01', duration_to: 80, duration_back: 85 })!.minutes).toBe(165);
    expect(normaliseFare({ origin: 'MNL', destination: 'CEB', price: 100, departure_at: '2027-05-01', duration_to: 80 })!.minutes).toBe(80);
  });
  it('rejects negative, non-numeric or route-less fares', () => {
    expect(normaliseFare({ origin: 'MNL', destination: 'CEB', price: -5, departure_at: '2027-05-01' })).toBeNull();
    expect(normaliseFare({ origin: 'MNL', destination: 'CEB', price: 'abc', departure_at: '2027-05-01' })).toBeNull();
    expect(normaliseFare({ price: 100, departure_at: '2027-05-01' })).toBeNull();
  });
  it('skips junk entries in a list', () => {
    const ok = { origin: 'MNL', destination: 'CEB', price: 100, departure_at: '2027-05-01' };
    expect(normaliseFares([null, 'x', 42, ok, { price: 0 }])).toHaveLength(1);
    expect(normaliseFares('not data')).toEqual([]);
  });
  it('sorts calendar days by date and keeps the first of equal prices', () => {
    const a = fare({ departAt: '2027-03-15T06:00:00+08:00', price: 8000, airline: 'PR' });
    const b = fare({ departAt: '2027-03-15T09:00:00+08:00', price: 8000, airline: '5J' });
    const c = fare({ departAt: '2027-03-02T09:00:00+08:00', price: 9000 });
    expect(toCalendar([a, b, c])).toEqual([
      { date: '2027-03-02', price: 9000, airline: '5J', stops: 0 },
      { date: '2027-03-15', price: 8000, airline: 'PR', stops: 0 },
    ]);
    expect(toCalendar([])).toEqual([]);
  });
});

describe('planner', () => {
  const input = { from: 'MNL', budget: 1e6, depart: '2027-03', nights: 3, pax: { adults: 2, kids: 0, infants: 0 }, scope: 'any' as const, style: 'tipid' as const };
  it('stays at least one night', () => {
    expect(tripDates({ depart: '2027-12-31', nights: 0 }, fare())).toEqual({ depart: '2027-12-31', ret: '2028-01-01' });
    const row = planTrips({ ...input, nights: 0 }, [fare({ to: 'CEB', price: 1000 })])[0];
    expect(row.stay).toBe(row.perDay);
  });
  it('scales daily spending by style and counts kids at a share', () => {
    expect(dailyFor('CEB', 'tipid', pax1)).toBe(1400);
    expect(dailyFor('CEB', 'sulit', pax1)).toBe(5500);
    expect(dailyFor('CEB', 'tipid', { adults: 1, kids: 1, infants: 1 })).toBe(Math.round(1400 * 1.6));
  });
  it('falls back to the city estimate for an airport code', () => {
    expect(dailyFor('NRT', 'tipid', pax1)).toBe(dailyFor('TYO', 'tipid', pax1));
  });
  it('ignores round trips without a return and keeps the cheapest per place', () => {
    const cheap = fare({ to: 'CEB', price: 2000, returnAt: '2027-03-17' });
    const dear = fare({ to: 'CEB', price: 3000, returnAt: '2027-03-17' });
    const oneWay = fare({ to: 'CEB', price: 900 });
    expect(applyRoundTrips([oneWay], [fare({ to: 'CEB', price: 100 })])).toEqual([oneWay]);
    expect(applyRoundTrips([oneWay], [dear, cheap])).toEqual([cheap]);
  });
  it('skips the origin itself and keeps the cheapest fare per destination', () => {
    const rows = planTrips(input, [fare({ to: 'MNL', price: 100 }), fare({ to: 'CEB', price: 2000 }), fare({ to: 'CEB', price: 1500 })]);
    expect(rows.map((r) => [r.to, r.fare.price])).toEqual([['CEB', 1500]]);
  });
  it('treats a budget exactly met as fitting', () => {
    const [row] = planTrips(input, [fare({ to: 'CEB', price: 1500 })]);
    const [exact] = planTrips({ ...input, budget: row.total }, [fare({ to: 'CEB', price: 1500 })]);
    expect(exact).toMatchObject({ left: 0, fits: true });
  });
});

describe('booking', () => {
  it('builds one-way Trip.com searches with babies', () => {
    const url = new URL(tripUrl(fare(), { adults: 2, kids: 0, infants: 1 }));
    expect(url.searchParams.get('triptype')).toBe('ow');
    expect(url.searchParams.get('babyqty')).toBe('1');
    expect(url.searchParams.has('rdate')).toBe(false);
  });
  it('ignores the API link for groups and leaves out the marker when unset', () => {
    const f = fare({ link: '/search/MNL1403TYO1?t=abc' });
    expect(aviasalesUrl(f, { adults: 2, kids: 0, infants: 1 })).toBe('https://www.aviasales.com/search/MNL1403TYO201');
    expect(aviasalesUrl(fare({ link: 'search/X' }), pax1)).toBe('https://www.aviasales.com/search/X');
  });
  it('marks Aviasales as affiliate with a marker but leaves Trip.com untracked without a program', () => {
    const opts = bookingOptions(fare(), pax1, { marker: 'm1' });
    expect(opts.find((o) => o.kind === 'ota')!.affiliate).toBe(false);
    expect(opts.find((o) => o.kind === 'meta')!.affiliate).toBe(true);
  });
  it('names airlines and builds logo URLs', () => {
    expect(airlineName('PR')).toBe('Philippine Airlines');
    expect(airlineName('ZZ', { ZZ: 'Zed Air' })).toBe('Zed Air');
    expect(airlineName('ZZ')).toBe('ZZ');
    expect(airlineLogo('5J')).toBe('https://pics.avs.io/64/64/5J.png');
    expect(airlineLogo('5J', 32)).toBe('https://pics.avs.io/32/32/5J.png');
  });
});
