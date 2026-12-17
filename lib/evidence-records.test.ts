import { describe, expect, it } from 'vitest';

import {
  calendarDaysBetween,
  claimedMismatch,
  evidenceKind,
  formatDayRange,
  recordsLabel,
} from './evidence-records';

describe('evidenceKind', () => {
  it('is Measured with a number and an Observation without', () => {
    expect(evidenceKind(14)).toBe('Measured');
    expect(evidenceKind(0)).toBe('Measured');
    expect(evidenceKind(null)).toBe('Observation');
  });
});

describe('recordsLabel', () => {
  it('tells unlinked, none cited and counts apart', () => {
    expect(recordsLabel(null)).toBe('Not linked to records');
    expect(recordsLabel(0)).toBe('No records cited');
    expect(recordsLabel(1)).toBe('1 record');
    expect(recordsLabel(1318)).toBe('1,318 records');
  });
});

describe('claimedMismatch', () => {
  it('returns the AI figure only when a count disagrees', () => {
    expect(claimedMismatch(14, 13)).toBe(14);
    expect(claimedMismatch(13, 13)).toBeNull();
    expect(claimedMismatch(81.5, 13)).toBeNull();
    expect(claimedMismatch(null, 13)).toBeNull();
    expect(claimedMismatch(14, 0)).toBeNull();
  });
});

describe('dates', () => {
  it('counts calendar days late in the zone', () => {
    expect(
      calendarDaysBetween(
        new Date('2026-09-09T11:16:00Z'),
        new Date('2026-09-13T09:40:00Z'),
        'UTC',
      ),
    ).toBe(4);
    expect(
      calendarDaysBetween(
        new Date('2026-09-13T11:00:00Z'),
        new Date('2026-09-12T09:00:00Z'),
        'UTC',
      ),
    ).toBe(0);
  });

  it('formats a range of days', () => {
    expect(
      formatDayRange(
        new Date('2026-08-28T20:00:00Z'),
        new Date('2026-09-13T09:40:00Z'),
        'UTC',
      ),
    ).toBe('28 Aug – 13 Sept');
    expect(
      formatDayRange(
        new Date('2026-08-23T11:00:00Z'),
        new Date('2026-08-23T12:00:00Z'),
        'UTC',
      ),
    ).toBe('23 Aug');
  });
});
