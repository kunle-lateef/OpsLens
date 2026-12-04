import { describe, expect, it } from 'vitest';

import { getMockStructuredOutput } from '@/lib/ai/mock';
import type { WeeklyMemoOutput } from '@/lib/ai/schemas';

import {
  formatReportPeriod,
  formatWritten,
  issueRefs,
  memoIssueIds,
  parseReportContent,
  resolveMemoRefs,
  weeklyMemoOutputSchema,
} from './reports';

const output = (over: Partial<WeeklyMemoOutput> = {}): WeeklyMemoOutput => ({
  headline: 'Late deliveries rose',
  summary: 'Delays climbed for a second week.',
  wentWrong: [{ text: 'Delays rose.', issueRef: 'I1' }],
  worthWatching: [{ text: 'Complaints may climb.', issueRef: 'I2' }],
  wentWell: [{ text: 'Orders held steady.', issueRef: null }],
  estimates: [{ text: 'Delays may keep rising.', issueRef: 'I1' }],
  recommendations: [
    {
      title: 'Ask for a date',
      reason: 'Most delays trace to them.',
      issueRef: 'I1',
    },
  ],
  ...over,
});

describe('issueRefs', () => {
  it('numbers issues from I1 in the order given', () => {
    const refs = issueRefs(['a', 'b']);
    expect([...refs.entries()]).toEqual([
      ['I1', 'a'],
      ['I2', 'b'],
    ]);
  });
});

describe('resolveMemoRefs', () => {
  const refs = issueRefs(['issue-a', 'issue-b']);

  it('swaps every ref for its issue id', () => {
    const result = resolveMemoRefs(output(), refs);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.memo.version).toBe(2);
    expect(result.memo.wentWrong[0].issueId).toBe('issue-a');
    expect(result.memo.worthWatching[0].issueId).toBe('issue-b');
    expect(result.memo.wentWell[0].issueId).toBeNull();
    expect(result.memo.estimates[0].issueId).toBe('issue-a');
    expect(result.memo.recommendations[0].issueId).toBe('issue-a');
  });

  it('rejects the memo when it cites a ref it was not given', () => {
    const result = resolveMemoRefs(
      output({
        wentWell: [{ text: 'x', issueRef: 'I9' }],
        estimates: [{ text: 'y', issueRef: 'I7' }],
      }),
      refs,
    );
    expect(result).toEqual({ ok: false, unknownRefs: ['I9', 'I7'] });
  });

  it('rejects any ref when no issues were offered', () => {
    const result = resolveMemoRefs(output(), new Map());
    expect(result.ok).toBe(false);
  });
});

describe('parseReportContent', () => {
  it('reads a memo', () => {
    const resolved = resolveMemoRefs(output(), issueRefs(['a', 'b']));
    if (!resolved.ok) throw new Error('setup');
    const content = parseReportContent(
      JSON.parse(JSON.stringify(resolved.memo)),
    );
    expect(content?.kind).toBe('memo');
  });

  it('reads a report in the earlier format', () => {
    const content = parseReportContent({
      biggestWins: ['a'],
      biggestRisks: [],
      anomalies: [],
      predictedRisks: [],
      recommendedPriorities: [],
    });
    expect(content?.kind).toBe('legacy');
  });

  it('returns null for anything else', () => {
    expect(parseReportContent({ headline: 'x' })).toBeNull();
    expect(parseReportContent(null)).toBeNull();
  });
});

describe('memoIssueIds', () => {
  it('lists each cited issue once', () => {
    const resolved = resolveMemoRefs(output(), issueRefs(['a', 'b']));
    if (!resolved.ok) throw new Error('setup');
    expect(memoIssueIds(resolved.memo)).toEqual(['a', 'b']);
  });
});

describe('formatReportPeriod', () => {
  const utc = (s: string) => new Date(`${s}Z`);

  it('shows one month once', () => {
    expect(
      formatReportPeriod(
        utc('2026-11-16T00:00:00'),
        utc('2026-11-23T00:00:00'),
        'UTC',
      ),
    ).toBe('16–22 Nov');
  });

  it('shows both months across a month end', () => {
    expect(
      formatReportPeriod(
        utc('2026-10-26T00:00:00'),
        utc('2026-11-02T00:00:00'),
        'UTC',
      ),
    ).toBe('26 Oct – 1 Nov');
  });

  it('shows years across a year end', () => {
    expect(
      formatReportPeriod(
        utc('2026-12-28T00:00:00'),
        utc('2027-01-04T00:00:00'),
        'UTC',
      ),
    ).toBe('28 Dec 2026 – 3 Jan 2027');
  });

  it('uses the organization time zone', () => {
    // 23:30 UTC on the 15th is already the 16th in Lagos (UTC+1).
    expect(
      formatReportPeriod(
        utc('2026-11-15T23:30:00'),
        utc('2026-11-22T23:30:00'),
        'Africa/Lagos',
      ),
    ).toBe('16–23 Nov');
  });
});

describe('formatWritten', () => {
  it('reads as weekday, day month, time', () => {
    expect(formatWritten(new Date('2026-11-23T06:00:00Z'), 'UTC')).toBe(
      'Mon 23 Nov, 06:00',
    );
  });
});

describe('weekly memo mock', () => {
  it('passes validation and cites only the refs in its prompt', () => {
    const fixture = getMockStructuredOutput(
      'report_weekly_summary',
      'Issues:\nI1 | Late deliveries | severity High',
    );
    const parsed = weeklyMemoOutputSchema.parse(fixture);
    const result = resolveMemoRefs(parsed, issueRefs(['a']));
    expect(result.ok).toBe(true);
  });

  it('cites nothing when its prompt lists no issues', () => {
    const fixture = getMockStructuredOutput(
      'report_weekly_summary',
      'Issues:\nnone',
    );
    const parsed = weeklyMemoOutputSchema.parse(fixture);
    expect(resolveMemoRefs(parsed, new Map()).ok).toBe(true);
  });
});
