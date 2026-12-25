// Dates: Manila's day against UTC's, month and year boundaries, and whole months next to exact days.
import { describe, expect, it, vi } from 'vitest';
import { isDay, isMonth, nextMonths, returnsBefore, todayPH } from '../src/lib/dates';
import { validateSearch } from '../src/lib/fares';
import { day, monthLabel, time } from '../src/lib/format';
import { sampleFares, samplePopular } from '../src/lib/sample';
import type { SearchQuery } from '../src/lib/types';

const pax = { adults: 1, kids: 0, infants: 0 };

describe('Manila time', () => {
  it('turns the day at midnight in Manila, not in London', () => {
    expect(todayPH(Date.parse('2027-02-28T15:59:59Z'))).toBe('2027-02-28');
    expect(todayPH(Date.parse('2027-02-28T16:00:00Z'))).toBe('2027-03-01');
  });
  it('starts the list of months with the month it is in Manila', () => {
    expect(nextMonths(2, Date.parse('2027-02-28T15:59:59Z'))).toEqual(['2027-02', '2027-03']);
    expect(nextMonths(2, Date.parse('2027-02-28T16:00:00Z'))).toEqual(['2027-03', '2027-04']);
  });
  it('rolls over the year and never skips a short month', () => {
    expect(nextMonths(3, Date.parse('2026-12-31T16:00:00Z'))).toEqual(['2027-01', '2027-02', '2027-03']);
    expect(nextMonths(3, Date.parse('2027-01-31T04:00:00Z'))).toEqual(['2027-01', '2027-02', '2027-03']);
    expect(nextMonths(3, Date.parse('2027-11-15T04:00:00Z'))).toEqual(['2027-11', '2027-12', '2028-01']);
  });
  it('leaves yesterday out of the sample fares during the first hours of a Manila day', () => {
    vi.useFakeTimers({ now: Date.parse('2027-03-09T17:00:00Z') }); // 1 am on March 10 in Manila
    expect(sampleFares({ from: 'MNL', to: 'CEB', depart: '2027-03-09' })).toEqual([]);
    const month = sampleFares({ from: 'MNL', to: 'CEB', depart: '2027-03' }).map((f) => f.departAt.slice(0, 10)).sort();
    expect(month[0]).toBe('2027-03-10');
    expect(month.at(-1)).toBe('2027-03-31');
  });
});

describe('real dates', () => {
  it('knows which months and days exist', () => {
    expect(['2027-01', '2027-12'].every(isMonth)).toBe(true);
    expect(['2027-00', '2027-13', '2027-1', '2027-01-01', ''].some(isMonth)).toBe(false);
    expect(['2028-02-29', '2027-04-30'].every(isDay)).toBe(true);
    expect(['2027-02-29', '2027-04-31', '2027-13-01', '2027-01-00', '2027-01', 'tomorrow'].some(isDay)).toBe(false);
  });
  it('compares a day with a whole month by the month', () => {
    expect(returnsBefore('2027-03', '2027-03-14')).toBe(false);
    expect(returnsBefore('2027-02', '2027-03-14')).toBe(true);
    expect(returnsBefore('2027-03-01', '2027-03')).toBe(false);
    expect(returnsBefore('2027-03-13', '2027-03-14')).toBe(true);
    expect(returnsBefore('2027-03-14', '2027-03-14')).toBe(false);
  });
  it('accepts any day of the month as the return and refuses dates from a broken link', () => {
    const q: SearchQuery = { from: 'MNL', to: 'CEB', depart: '2027-03-14', ret: '2027-03', pax };
    expect(validateSearch(q, '2027-01-01')).toBeNull();
    expect(validateSearch({ ...q, ret: 'soon' }, '2027-01-01')).toBe('Pick a return date or month.');
    expect(validateSearch({ ...q, depart: '2027-02-30', ret: undefined }, '2027-01-01')).toBe('Pick a departure date or month.');
  });
});

describe('dates on screen', () => {
  it('shows the day at the departure city, to match the time next to it', () => {
    // Already March 20 in Manila, but the ticket says March 19.
    expect(day('2027-03-19T22:10:00+04:00')).toBe(day('2027-03-19'));
    expect(time('2027-03-19T22:10:00+04:00')).toBe('22:10');
    // Still March 18 in Manila.
    expect(day('2027-03-19T00:30:00+09:00')).toBe(day('2027-03-19'));
    expect(day('2027-03-19')).toContain('19');
  });
  it('names the month at both ends of a year', () => {
    expect(monthLabel('2027-01')).toContain('2027');
    expect(monthLabel('2027-12')).toContain('2027');
  });
});

describe('sample round trips', () => {
  it('never return before they leave', () => {
    const fares = sampleFares({ from: 'MNL', to: 'CEB', depart: '2099-03', ret: '2099-03-10' });
    expect(fares.length).toBe(10);
    expect(fares.every((f) => f.returnAt!.slice(0, 10) >= f.departAt.slice(0, 10))).toBe(true);
  });
  it('return in the month asked for', () => {
    for (const ret of ['2099-03', '2099-05']) {
      const fares = sampleFares({ from: 'MNL', to: 'TYO', depart: '2099-03', ret });
      expect(fares.length).toBe(31);
      expect(fares.every((f) => f.returnAt!.startsWith(ret) && isDay(f.returnAt!.slice(0, 10)))).toBe(true);
      expect(fares.every((f) => f.returnAt!.slice(0, 10) >= f.departAt.slice(0, 10))).toBe(true);
    }
  });
  it('are not made up for places that do not exist', () => {
    expect(sampleFares({ from: 'MNL', to: 'QQQ', depart: '2099-03' })).toEqual([]);
    expect(samplePopular('QQQ', '2099-03')).toEqual([]);
  });
});
