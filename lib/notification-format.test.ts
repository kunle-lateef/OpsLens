import { describe, expect, it } from 'vitest';

import {
  combineNotifications,
  groupNotifications,
  newRowCount,
  splitNotificationMessage,
} from '@/lib/notification-format';

describe('splitNotificationMessage', () => {
  it('leads with the subject and keeps the kind of event as detail', () => {
    expect(
      splitNotificationMessage('New High issue: Stock-outs at Ikeja DC'),
    ).toEqual({
      title: 'Stock-outs at Ikeja DC',
      detail: 'New issue detected',
    });
    expect(
      splitNotificationMessage(
        'Recommendation pending your review: Late riders',
      ),
    ).toEqual({
      title: 'Late riders',
      detail: 'Next step waiting for your decision',
    });
  });

  it('leaves a message without a prefix whole', () => {
    expect(splitNotificationMessage('Import finished')).toEqual({
      title: 'Import finished',
      detail: null,
    });
  });
});

describe('groupNotifications', () => {
  it('groups by day in the workspace time zone with short times', () => {
    const now = new Date('2026-12-08T10:00:00Z');
    const groups = groupNotifications(
      [
        { id: 'a', createdAt: new Date('2026-12-08T05:52:00Z') },
        { id: 'b', createdAt: new Date('2026-12-07T17:10:00Z') },
        { id: 'c', createdAt: new Date('2026-12-03T09:00:00Z') },
      ],
      now,
      'Africa/Lagos',
    );
    expect(groups.map((g) => g.label)).toEqual([
      'Today',
      'Yesterday',
      'Thursday 3 Dec',
    ]);
    expect(groups[0].items[0].time).toBe('06:52');
    expect(groups[1].items[0].time).toBe('Mon 18:10');
  });
});

const note = (
  id: string,
  message: string,
  at: string,
  extra: { eventId?: string | null; status?: string } = {},
) => ({
  id,
  message,
  eventId: extra.eventId === undefined ? 'issue-1' : extra.eventId,
  linkUrl: '/issues/issue-1',
  status: extra.status ?? 'Sent',
  createdAt: new Date(at),
});

describe('combineNotifications (UX audit n1)', () => {
  const pending = note(
    'b',
    'Recommendation pending your review: Delivery delays',
    '2026-09-06T11:51:02Z',
  );
  const detected = note(
    'a',
    'New High issue: Delivery delays',
    '2026-09-06T11:51:01Z',
  );

  it('shows one row per issue per day, newest first', () => {
    const [row, ...rest] = combineNotifications([pending, detected], 'UTC');
    expect(rest).toEqual([]);
    expect(row.latest.id).toBe('b');
    expect(row.title).toBe('Delivery delays');
    expect(row.detail).toBe('Next step waiting for your decision · New issue');
    expect(row.createdAt).toEqual(pending.createdAt);
  });

  it('keeps a lone new issue as "New issue detected"', () => {
    expect(combineNotifications([detected], 'UTC')[0].detail).toBe(
      'New issue detected',
    );
  });

  it('does not combine across days or without an issue', () => {
    const nextDay = note(
      'c',
      'Recommendation pending your review: Delivery delays',
      '2026-09-07T09:00:00Z',
    );
    const noIssue = note('d', 'Import finished', '2026-09-06T12:00:00Z', {
      eventId: null,
    });
    const alsoNoIssue = note('e', 'Import finished', '2026-09-06T11:00:00Z', {
      eventId: null,
    });
    expect(
      combineNotifications(
        [nextDay, noIssue, pending, alsoNoIssue, detected],
        'UTC',
      ).map((row) => row.latest.id),
    ).toEqual(['c', 'd', 'b', 'e']);
  });

  it('stays unread until every part is read, and counts rows as new', () => {
    const readPending = { ...pending, status: 'Read' };
    const rows = combineNotifications([readPending, detected], 'UTC');
    expect(rows[0].unread).toBe(true);
    expect(newRowCount(rows, [readPending, detected], 1)).toBe(1);

    const both = combineNotifications([pending, detected], 'UTC');
    expect(newRowCount(both, [pending, detected], 2)).toBe(1);
    // Two more unread beyond the loaded list count one each.
    expect(newRowCount(both, [pending, detected], 4)).toBe(3);

    const allRead = combineNotifications(
      [readPending, { ...detected, status: 'Read' }],
      'UTC',
    );
    expect(allRead[0].unread).toBe(false);
  });
});
