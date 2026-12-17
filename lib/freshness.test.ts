import { describe, expect, it } from 'vitest';

import { formatToday } from '@/lib/freshness';

describe('formatToday', () => {
  it('names the day', () => {
    expect(formatToday(new Date('2026-11-24T07:30:00Z'), 'Africa/Lagos')).toBe(
      'Tue 24 Nov',
    );
  });

  it('uses the workspace timezone for the date, not UTC', () => {
    expect(formatToday(new Date('2026-11-24T23:30:00Z'), 'Africa/Lagos')).toBe(
      'Wed 25 Nov',
    );
  });
});
