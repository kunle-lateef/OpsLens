import { describe, expect, it } from 'vitest';

import {
  buildTimelineDays,
  dayHeading,
  dayKeysEndingAt,
  eventSentence,
  inDepartment,
  meetsSeverity,
  parseTimelineQuery,
  recentDayKeys,
  severityMix,
  timelineHref,
  type TimelineEvent,
} from '@/lib/timeline';

function event(overrides: Partial<TimelineEvent>): TimelineEvent {
  return {
    id: 'e',
    type: 'DELIVERY_DELAYED',
    entityType: 'Delivery',
    timestamp: new Date('2026-11-24T05:30:00Z'),
    severity: 'High',
    groupKey: null,
    label: null,
    source: null,
    ...overrides,
  };
}

describe('parseTimelineQuery and timelineHref', () => {
  it('falls back to the defaults', () => {
    expect(parseTimelineQuery({ period: 'year', dept: 'hr' })).toEqual({
      period: '7d',
      department: null,
      severity: 'all',
      grouped: true,
      end: null,
    });
  });

  it('round-trips the choices and leaves defaults out', () => {
    const query = parseTimelineQuery({
      period: '30d',
      dept: 'finance',
      severity: 'high',
      group: 'off',
      end: '2026-09-13',
    });
    expect(timelineHref(query, {})).toBe(
      '/timeline?period=30d&dept=finance&severity=high&group=off&end=2026-09-13',
    );
    expect(timelineHref(query, { end: null })).toBe(
      '/timeline?period=30d&dept=finance&severity=high&group=off',
    );
    expect(timelineHref(parseTimelineQuery({}), {})).toBe('/timeline');
  });

  it('ignores an end day that is not a real date', () => {
    for (const end of ['2026-02-30', '13-09-2026', '2026-9-13', 'today'])
      expect(parseTimelineQuery({ end }).end).toBeNull();
  });
});

describe('filters', () => {
  it('keeps events at or above the severity floor', () => {
    expect(meetsSeverity('Medium', 'medium')).toBe(true);
    expect(meetsSeverity('Low', 'medium')).toBe(false);
    expect(meetsSeverity(null, 'medium')).toBe(false);
    expect(meetsSeverity(null, 'all')).toBe(true);
    expect(meetsSeverity('High', 'high')).toBe(true);
  });

  it('maps event types to departments', () => {
    expect(inDepartment('INVOICE_OVERDUE', 'finance')).toBe(true);
    expect(inDepartment('INVOICE_OVERDUE', 'logistics')).toBe(false);
    expect(inDepartment('SOMETHING_NEW', null)).toBe(true);
  });
});

describe('days', () => {
  it('lists the last N calendar days in the org time zone, oldest first', () => {
    // 23:30 UTC on the 23rd is already the 24th in Lagos (UTC+1).
    const now = new Date('2026-11-23T23:30:00Z');
    expect(recentDayKeys(now, 'Africa/Lagos', 3)).toEqual([
      '2026-11-22',
      '2026-11-23',
      '2026-11-24',
    ]);
  });

  it('lists N days ending on a chosen day, across a month end', () => {
    expect(dayKeysEndingAt('2026-03-01', 3)).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ]);
  });

  it('names today and yesterday', () => {
    expect(dayHeading('2026-11-24', '2026-11-24').title).toBe('Today');
    expect(dayHeading('2026-11-23', '2026-11-24').title).toBe('Yesterday');
    expect(dayHeading('2026-11-20', '2026-11-24')).toEqual({
      title: 'Fri 20 Nov',
      date: 'Fri 20 Nov',
    });
  });
});

describe('eventSentence', () => {
  it('writes a sentence when the subject is certain', () => {
    expect(eventSentence(event({ label: 'Order #48213' }))).toBe(
      'Order #48213 was delivered late',
    );
    expect(eventSentence(event({}))).toBe('A delivery arrived late');
  });

  it('falls back to the type and label otherwise', () => {
    expect(
      eventSentence(
        event({
          type: 'SUPPLIER_DELAY',
          entityType: 'Supplier',
          label: 'Ewa Glass',
        }),
      ),
    ).toBe('Supplier delay — Ewa Glass');
  });
});

describe('severityMix', () => {
  it('counts critical, high and the rest', () => {
    expect(
      severityMix([
        { severity: 'Critical' },
        { severity: 'High' },
        { severity: 'Low' },
        { severity: null },
      ]),
    ).toEqual({ critical: 1, high: 1, other: 2, total: 4 });
  });
});

describe('buildTimelineDays', () => {
  const a = event({
    id: 'a',
    groupKey: 'order:1',
    timestamp: new Date('2026-11-24T05:30:00Z'),
  });
  const b = event({
    id: 'b',
    type: 'COMPLAINT_CREATED',
    entityType: 'Complaint',
    groupKey: 'order:1',
    timestamp: new Date('2026-11-24T06:12:00Z'),
  });
  const c = event({ id: 'c', timestamp: new Date('2026-11-23T10:00:00Z') });

  it('groups events that share a real key, newest days first', () => {
    const days = buildTimelineDays([b, a, c], 'UTC', true);
    expect(days.map((d) => d.key)).toEqual(['2026-11-24', '2026-11-23']);
    expect(days[0].items).toHaveLength(1);
    expect(days[0].items[0]).toMatchObject({ kind: 'group', key: 'order:1' });
    const group = days[0].items[0];
    if (group.kind === 'group') {
      expect(group.events.map((e) => e.id)).toEqual(['a', 'b']);
    }
  });

  it('lists every event on its own when grouping is off', () => {
    const days = buildTimelineDays([b, a, c], 'UTC', false);
    expect(days[0].items.map((i) => i.kind === 'event' && i.event.id)).toEqual([
      'b',
      'a',
    ]);
  });

  it('never groups a lone event', () => {
    const days = buildTimelineDays([a, c], 'UTC', true);
    expect(days[0].items[0]).toMatchObject({ kind: 'event' });
  });
});
