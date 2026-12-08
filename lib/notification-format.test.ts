import { describe, expect, it } from 'vitest';

import {
  groupNotifications,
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
      detail: 'Recommendation pending your review',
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
