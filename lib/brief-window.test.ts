import { describe, expect, it } from 'vitest';

import {
  currentWindow,
  formatWindowRange,
  parseWeekParam,
  previousWindow,
  startOfDayInZone,
  weekEndingOn,
  weekParam,
} from './brief-window';

const LAGOS = 'Africa/Lagos'; // UTC+1, no daylight saving
const LONDON = 'Europe/London';

describe('startOfDayInZone', () => {
  it('returns local midnight as a UTC instant', () => {
    const start = startOfDayInZone(new Date('2026-12-16T06:30:00Z'), LAGOS);
    expect(start.toISOString()).toBe('2026-12-15T23:00:00.000Z');
  });

  it('handles a daylight-saving day', () => {
    // London moves to BST on 29 March 2026: midnight is still GMT.
    const start = startOfDayInZone(new Date('2026-03-29T15:00:00Z'), LONDON);
    expect(start.toISOString()).toBe('2026-03-29T00:00:00.000Z');
    const after = startOfDayInZone(new Date('2026-03-30T15:00:00Z'), LONDON);
    expect(after.toISOString()).toBe('2026-03-29T23:00:00.000Z');
  });
});

describe('currentWindow', () => {
  it('covers the last 7 calendar days, today included', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    const window = currentWindow(now, LAGOS);
    expect(window.start.toISOString()).toBe('2026-12-09T23:00:00.000Z');
    expect(window.end).toBe(now);
    expect(window.isCurrent).toBe(true);
    expect(formatWindowRange(window, LAGOS)).toBe('10–16 Dec');
  });

  it('compares with the 7 days before it', () => {
    const window = currentWindow(new Date('2026-12-16T10:00:00Z'), LAGOS);
    const before = previousWindow(window, LAGOS);
    expect(formatWindowRange(before, LAGOS)).toBe('3–9 Dec');
    expect(before.end).toBe(window.start);
  });
});

describe('weekEndingOn', () => {
  it('ends with the given day', () => {
    const window = weekEndingOn(new Date('2026-09-13T15:00:00Z'), LAGOS);
    expect(formatWindowRange(window, LAGOS)).toBe('7–13 Sept');
    expect(window.isCurrent).toBe(false);
    expect(weekParam(window, LAGOS)).toBe('2026-09-13');
  });

  it('names both months when the week spans two', () => {
    const window = weekEndingOn(new Date('2026-12-04T12:00:00Z'), LAGOS);
    expect(formatWindowRange(window, LAGOS)).toBe('28 Nov – 4 Dec');
  });
});

describe('parseWeekParam', () => {
  const now = new Date('2026-12-16T10:00:00Z');

  it('reads a past week', () => {
    const window = parseWeekParam('2026-09-13', now, LAGOS);
    expect(window && formatWindowRange(window, LAGOS)).toBe('7–13 Sept');
  });

  it('ignores missing, malformed, impossible and unfinished weeks', () => {
    expect(parseWeekParam(undefined, now, LAGOS)).toBeNull();
    expect(parseWeekParam('13-09-2026', now, LAGOS)).toBeNull();
    expect(parseWeekParam('2026-02-30', now, LAGOS)).toBeNull();
    expect(parseWeekParam('2026-12-16', now, LAGOS)).toBeNull();
    expect(parseWeekParam('2027-01-01', now, LAGOS)).toBeNull();
  });

  it('accepts yesterday', () => {
    expect(parseWeekParam('2026-12-15', now, LAGOS)).not.toBeNull();
  });
});
