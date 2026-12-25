// The planner's dates and the price watch: planned days, answers left from an earlier visit, real against sample prices.
import { describe, expect, it } from 'vitest';
import { groupTotal } from '../src/lib/fares';
import { longWeekends } from '../src/lib/holidays';
import { applyRoundTrips, freshPlan, planTrips, shownDates } from '../src/lib/planner';
import { checked, forgetPrices, savedId, type Saved } from '../src/lib/saved';
import type { Fare, SearchQuery } from '../src/lib/types';

const fare = (o: Partial<Fare> = {}): Fare => ({
  from: 'MNL', to: 'CEB', fromAirport: 'MNL', toAirport: 'CEB', price: 1500, airline: '5J', departAt: '2027-04-20T06:45:00+08:00', stops: 0, ...o,
});

describe('trip dates', () => {
  it('stay the ones planned when the fare is from another day, and say so', () => {
    expect(shownDates({ depart: '2027-04-09', nights: 2 }, fare())).toEqual({ start: '2027-04-09', end: '2027-04-11', exact: false });
  });
  it('follow the fare when any day of the month will do', () => {
    expect(shownDates({ depart: '2027-04', nights: 3 }, fare({ departAt: '2027-04-29T06:45:00+08:00' }))).toEqual({ start: '2027-04-29', end: '2027-05-02', exact: true });
  });
  it('are a round trip\'s own', () => {
    const rt = fare({ departAt: '2027-04-09T06:00:00+08:00', returnAt: '2027-04-11T22:00:00+08:00' });
    expect(shownDates({ depart: '2027-04-09', nights: 2 }, rt)).toEqual({ start: '2027-04-09', end: '2027-04-11', exact: true });
  });
});

describe('budget', () => {
  const input = { from: 'MNL', budget: 30000, depart: '2027-04', nights: 3, pax: { adults: 2, kids: 1, infants: 1 }, scope: 'any' as const, style: 'tipid' as const };
  it('adds flights both ways for the group to every night there', () => {
    const [row] = planTrips(input, [fare()]);
    // Flights: 3000 × (2 adults + 1 kid + 0.1 infant). Per day: 1400 × (2 + 0.6).
    expect(row).toMatchObject({ flights: 9300, perDay: 3640, stay: 10920, total: 20220, left: 9780, fits: true });
    expect(row.flights).toBe(groupTotal(3000, input.pax));
  });
  it('changes sides when the round trip turns out dearer than two one-ways', () => {
    const tight = { ...input, budget: 20220 };
    expect(planTrips(tight, [fare()])[0].fits).toBe(true);
    const rt = fare({ price: 3200, returnAt: '2027-04-23T10:00:00+08:00' });
    expect(planTrips(tight, applyRoundTrips([fare()], [rt]))[0]).toMatchObject({ fits: false, left: -620, roundTrip: true });
  });
});

describe('answers from an earlier visit', () => {
  const months = ['2027-03', '2027-04', '2027-05'];
  it('keep dates that can still be picked', () => {
    const plan = { month: '2027-05', depart: '2027-03-25' };
    expect(freshPlan(plan, months, '2027-03-25')).toBe(plan);
  });
  it('lose the ones that have passed', () => {
    expect(freshPlan({ month: '2027-02', depart: '2027-03-25' }, months, '2027-03-26')).toEqual({ month: '2027-04', depart: '' });
  });
});

describe('long weekends', () => {
  it('cross into the new year', () => {
    const [first] = longWeekends('2027-12-27', 1);
    expect(first).toMatchObject({ start: '2027-12-30', end: '2028-01-02', days: 4 });
  });
  it('start today when today is already part of one', () => {
    expect(longWeekends('2027-03-26', 1)[0]).toMatchObject({ start: '2027-03-26', end: '2027-03-28', days: 3 });
  });
});

describe('price watch', () => {
  const q: SearchQuery = { from: 'MNL', to: 'CEB', depart: '2027-04', pax: { adults: 1, kids: 0, infants: 0 } };
  const at = '2027-03-10T02:00:00Z';
  const real: Saved = { id: savedId(q), q, lastPrice: 2000, checkedAt: '2027-03-01T00:00:00Z', sample: false };

  it('compares two real prices', () => {
    expect(checked(real, 1800, at, false)).toMatchObject({ prevPrice: 2000, lastPrice: 1800, checkedAt: at, sample: false });
  });
  it('never shows a change from or to a sample price', () => {
    const sample = { ...real, sample: true };
    expect(checked(sample, 1800, at, false)).toMatchObject({ prevPrice: undefined, lastPrice: 1800, sample: false });
    expect(checked(sample, 1800, at, true)).toMatchObject({ prevPrice: undefined, lastPrice: 1800, sample: true });
    expect(checked(real, 1800, at, true)).toBe(real);
    expect(checked({ id: real.id, q }, 1800, at, false).prevPrice).toBeUndefined();
  });
  it('keeps direct-only searches apart', () => {
    expect(savedId({ ...q, directOnly: true })).not.toBe(savedId(q));
    expect(savedId({ ...q, directOnly: false })).toBe(savedId(q));
  });
  it('forgets old prices nobody can vouch for, but not the searches', () => {
    expect(forgetPrices([{ id: 'old', q: { ...q, directOnly: true }, lastPrice: 999, prevPrice: 1200, checkedAt: at }])).toEqual([
      { id: savedId({ ...q, directOnly: true }), q: { ...q, directOnly: true } },
    ]);
  });
});
