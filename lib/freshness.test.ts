import { describe, expect, it } from 'vitest';

import { formatFreshness } from '@/lib/freshness';

describe('formatFreshness', () => {
  const now = new Date('2026-11-24T07:30:00Z');

  it('shows only the time when the data was updated today', () => {
    const updated = new Date('2026-11-24T06:00:00Z');
    expect(formatFreshness(now, updated, 'Africa/Lagos')).toBe(
      'Tue 24 Nov · updated 07:00',
    );
  });

  it('names the day when the data is older than today', () => {
    const updated = new Date('2026-11-23T17:02:00Z');
    expect(formatFreshness(now, updated, 'Africa/Lagos')).toBe(
      'Tue 24 Nov · updated Mon 23 Nov, 18:02',
    );
  });

  it('says so when nothing has been imported yet', () => {
    expect(formatFreshness(now, null, 'UTC')).toBe('Tue 24 Nov · no data yet');
  });

  it('uses the workspace timezone for the date, not UTC', () => {
    const lateUtc = new Date('2026-11-24T23:30:00Z');
    expect(formatFreshness(lateUtc, lateUtc, 'Africa/Lagos')).toBe(
      'Wed 25 Nov · updated 00:30',
    );
  });
});
