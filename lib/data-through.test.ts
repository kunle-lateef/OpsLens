import { describe, expect, it } from 'vitest';

import {
  ageInDays,
  capAtNow,
  describeSourceThrough,
  formatAge,
  freshnessLine,
  isStale,
  newestDataThrough,
  STALE_AFTER_DAYS,
} from './data-through';

const TZ = 'UTC';
const NOW = new Date('2026-12-17T07:00:00Z');

describe('newestDataThrough', () => {
  it('picks the newest kind of record', () => {
    expect(
      newestDataThrough({
        orders: new Date('2026-09-06T11:00:00Z'),
        deliveries: new Date('2026-09-13T09:40:00Z'),
        payments: null,
      }),
    ).toEqual({ at: new Date('2026-09-13T09:40:00Z'), source: 'deliveries' });
  });

  it('is null with no records', () => {
    expect(newestDataThrough({ orders: null })).toBeNull();
  });
});

describe('age', () => {
  it('counts calendar days and caps future dates', () => {
    expect(ageInDays(NOW, new Date('2026-09-13T09:40:00Z'), TZ)).toBe(95);
    expect(ageInDays(NOW, new Date('2026-12-17T01:00:00Z'), TZ)).toBe(0);
    expect(capAtNow(new Date('2027-01-01T00:00:00Z'), NOW)).toEqual(NOW);
    expect(formatAge(1)).toBe('1 day old');
  });

  it(`counts as out of date after ${STALE_AFTER_DAYS} days`, () => {
    expect(isStale(NOW, new Date('2026-12-14T23:00:00Z'), TZ)).toBe(false);
    expect(isStale(NOW, new Date('2026-12-13T23:00:00Z'), TZ)).toBe(true);
  });
});

describe('freshnessLine', () => {
  const base = {
    now: NOW,
    lastImportAt: new Date('2026-08-16T11:16:00Z'),
    timeZone: TZ,
    sourceNoun: 'delivery',
  };
  const old = {
    at: new Date('2026-09-13T09:40:00Z'),
    source: 'deliveries',
  } as const;

  it('reads the records, not the import, and warns with the age', () => {
    expect(
      freshnessLine({ ...base, through: old, warnWhenStale: true }),
    ).toEqual({
      text: 'Data through Sun 13 Sept, 95 days old',
      stale: true,
      detail:
        'Newest record: a delivery on Sun 13 Sept. Last import: Sun 16 Aug.',
    });
  });

  it('shows the date without the warning in a sample workspace', () => {
    const line = freshnessLine({ ...base, through: old, warnWhenStale: false });
    expect(line.text).toBe('Data through Sun 13 Sept');
    expect(line.stale).toBe(false);
  });

  it('reads plainly when data is current', () => {
    const line = freshnessLine({
      ...base,
      through: { at: new Date('2026-12-17T06:40:00Z'), source: 'orders' },
      warnWhenStale: true,
    });
    expect(line).toMatchObject({
      text: 'Data through today, 06:40',
      stale: false,
    });
  });

  it('says so when there is no data', () => {
    expect(
      freshnessLine({
        ...base,
        through: null,
        lastImportAt: null,
        warnWhenStale: true,
      }),
    ).toEqual({
      text: 'No data yet',
      stale: false,
      detail: 'No file imported yet.',
    });
  });
});

describe('describeSourceThrough', () => {
  it('adds the age only when out of date', () => {
    expect(
      describeSourceThrough(NOW, new Date('2026-12-17T06:58:00Z'), TZ),
    ).toBe('Through today, 06:58');
    expect(
      describeSourceThrough(NOW, new Date('2026-09-13T09:40:00Z'), TZ),
    ).toBe('Through Sun 13 Sept · 95 days old');
    expect(
      describeSourceThrough(NOW, new Date('2026-09-06T11:00:00Z'), TZ, true),
    ).toBe('Stock as of Sun 6 Sept · 102 days old');
  });
});
