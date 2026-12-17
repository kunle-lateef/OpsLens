import { describe, expect, it } from 'vitest';

import {
  describeHealthChange,
  describeWeekChange,
  formatBriefDate,
  formatDetected,
  formatEvidenceValue,
  formatHealthChange,
  formatMoney,
} from '@/lib/brief-format';

describe('describeWeekChange', () => {
  it('shows last week and the percentage change', () => {
    expect(describeWeekChange(142, 109)).toBe('109 last week · +30%');
    expect(describeWeekChange(80, 100)).toBe('100 last week · −20%');
  });

  it('says no change when the counts match', () => {
    expect(describeWeekChange(12, 12)).toBe('12 last week · no change');
  });

  it('never divides by zero', () => {
    expect(describeWeekChange(5, 0)).toBe('None last week');
    expect(describeWeekChange(0, 0)).toBe('None this week or last');
  });

  it('names "the week before" when counting an earlier week', () => {
    expect(describeWeekChange(142, 109, true)).toBe(
      '109 the week before · +30%',
    );
    expect(describeWeekChange(0, 0, true)).toBe(
      'None that week or the week before',
    );
  });
});

describe('describeHealthChange', () => {
  const tz = 'Africa/Lagos';
  const now = new Date('2026-11-24T07:00:00Z');

  it('labels a change from the day before as "yesterday"', () => {
    const change = describeHealthChange(
      [
        { overall: 83, capturedAt: new Date('2026-11-23T08:00:00Z') },
        { overall: 79, capturedAt: new Date('2026-11-24T06:30:00Z') },
      ],
      now,
      tz,
    );
    expect(change).toEqual({ delta: -4, since: 'yesterday' });
    expect(formatHealthChange(change!)).toBe('−4 since yesterday');
  });

  it('names the date when the earlier snapshot is older than yesterday', () => {
    const change = describeHealthChange(
      [
        { overall: 70, capturedAt: new Date('2026-11-20T08:00:00Z') },
        { overall: 72, capturedAt: new Date('2026-11-24T06:30:00Z') },
      ],
      now,
      tz,
    );
    expect(change).toEqual({ delta: 2, since: 'Fri 20 Nov' });
    expect(formatHealthChange(change!)).toBe('+2 since Fri 20 Nov');
  });

  it('returns null without two points or without one from today', () => {
    expect(
      describeHealthChange(
        [{ overall: 79, capturedAt: new Date('2026-11-24T06:30:00Z') }],
        now,
        tz,
      ),
    ).toBeNull();
    expect(
      describeHealthChange(
        [
          { overall: 83, capturedAt: new Date('2026-11-21T08:00:00Z') },
          { overall: 79, capturedAt: new Date('2026-11-22T08:00:00Z') },
        ],
        now,
        tz,
      ),
    ).toBeNull();
  });

  it('says so when nothing moved', () => {
    expect(formatHealthChange({ delta: 0, since: 'yesterday' })).toBe(
      'No change since yesterday',
    );
  });
});

describe('formatEvidenceValue', () => {
  it('pairs the value with its comparison', () => {
    expect(formatEvidenceValue(14, 6)).toBe('14, was 6');
  });

  it('shows the value alone, or nothing', () => {
    expect(formatEvidenceValue(2.25, null)).toBe('2.3');
    expect(formatEvidenceValue(null, 6)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('uses the currency symbol in compact form', () => {
    expect(formatMoney(28_600_000, 'NGN')).toBe('₦28.6m');
  });

  it('never guesses a currency', () => {
    expect(formatMoney(1500, null)).toBe('1.5k');
    expect(formatMoney(1500, 'not-a-code')).toBe('1.5k not-a-code');
  });
});

describe('formatBriefDate', () => {
  it('prints the day in the organization time zone', () => {
    expect(
      formatBriefDate(new Date('2026-11-24T23:30:00Z'), 'Africa/Lagos'),
    ).toBe('WEDNESDAY 25 NOVEMBER');
  });
});

describe('formatDetected', () => {
  const tz = 'Africa/Lagos';
  const now = new Date('2026-11-24T07:00:00Z');

  it('gives the time for an issue detected today', () => {
    expect(formatDetected(now, new Date('2026-11-24T05:04:00Z'), tz)).toBe(
      'Detected today, 06:04',
    );
  });

  it('gives the date for an older issue', () => {
    expect(formatDetected(now, new Date('2026-08-16T10:00:00Z'), tz)).toBe(
      'Detected Sun 16 Aug',
    );
  });
});
