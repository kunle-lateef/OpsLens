import { describe, expect, it } from 'vitest';

import {
  activityActor,
  buildStatusSteps,
  describeActivity,
  formatChange,
  formatOpenFor,
  issuePosition,
  latestReopen,
} from '@/lib/issue-detail';

const detectedAt = new Date('2026-11-23T05:10:00Z');
const base = {
  status: 'InProgress' as const,
  detectedAt,
  acknowledgedAt: null,
  resolvedAt: null,
};

describe('buildStatusSteps', () => {
  it('marks recorded steps done, the current one current and the rest upcoming', () => {
    const steps = buildStatusSteps(base, [
      { status: 'Reviewed', at: new Date('2026-11-23T08:02:00Z'), by: 'Funmi' },
      {
        status: 'Acknowledged',
        at: new Date('2026-11-23T08:15:00Z'),
        by: 'Funmi',
      },
      {
        status: 'InProgress',
        at: new Date('2026-11-23T10:42:00Z'),
        by: 'Tunde',
      },
    ]);
    expect(steps.map((s) => s.state)).toEqual([
      'done',
      'done',
      'done',
      'current',
      'upcoming',
    ]);
    expect(steps[0]).toMatchObject({ at: detectedAt, by: 'OpsLens' });
    expect(steps[3].by).toBe('Tunde');
    expect(steps[4].at).toBeNull();
  });

  it('never shows a step the issue jumped past as done', () => {
    const steps = buildStatusSteps(base, [
      {
        status: 'InProgress',
        at: new Date('2026-11-23T10:42:00Z'),
        by: 'Tunde',
      },
    ]);
    expect(steps[1].state).toBe('skipped');
    expect(steps[2].state).toBe('skipped');
    expect(steps[1].at).toBeNull();
  });

  it('falls back to the stored acknowledged time when no move was logged', () => {
    const at = new Date('2026-11-23T09:00:00Z');
    const steps = buildStatusSteps(
      { ...base, status: 'Acknowledged', acknowledgedAt: at },
      [],
    );
    expect(steps[2]).toMatchObject({ state: 'current', at, by: null });
  });

  it('ends a dismissed issue on Dismissed, shown as done', () => {
    const steps = buildStatusSteps({ ...base, status: 'Dismissed' }, [
      { status: 'Dismissed', at: new Date('2026-11-24T08:00:00Z'), by: 'Ada' },
    ]);
    expect(steps.map((s) => s.label)).toEqual([
      'Detected',
      'Reviewed',
      'Acknowledged',
      'In progress',
      'Dismissed',
    ]);
    expect(steps[4].state).toBe('done');
    expect(steps[3].state).toBe('skipped');
  });
});

describe('formatChange', () => {
  it('gives a signed percentage against the comparison', () => {
    expect(formatChange(14, 6)).toBe('+133%');
    expect(formatChange(81, 88)).toBe('−8%');
    expect(formatChange(5, 5)).toBe('No change');
  });

  it('gives nothing without a usable baseline', () => {
    expect(formatChange(14, null)).toBeNull();
    expect(formatChange(null, 6)).toBeNull();
    expect(formatChange(3, 0)).toBeNull();
  });
});

describe('describeActivity', () => {
  const titles = new Map([['rec-1', 'Reroute via Apapa DC']]);

  it('describes status moves', () => {
    expect(
      describeActivity(
        {
          action: 'issue.status_changed',
          entityId: 'i',
          newValue: { status: 'InProgress' },
        },
        titles,
      ),
    ).toBe('moved this to In progress');
  });

  it('names the recommendation that was decided', () => {
    expect(
      describeActivity(
        {
          action: 'recommendation.decided',
          entityId: 'rec-1',
          newValue: { status: 'Accepted' },
        },
        titles,
      ),
    ).toBe('accepted “Reroute via Apapa DC”');
    expect(
      describeActivity(
        {
          action: 'recommendation.decided',
          entityId: 'rec-1',
          newValue: { status: 'Modified' },
        },
        titles,
      ),
    ).toBe('marked “Reroute via Apapa DC” as modified');
  });
});

describe('issuePosition', () => {
  it('finds the neighbours in the open list', () => {
    expect(issuePosition(['a', 'b', 'c'], 'b')).toEqual({
      position: 2,
      total: 3,
      previousId: 'a',
      nextId: 'c',
    });
    expect(issuePosition(['a'], 'z')).toBeNull();
  });
});

describe('formatOpenFor', () => {
  it('rounds down to whole days', () => {
    const now = new Date('2026-11-25T06:00:00Z');
    expect(formatOpenFor(new Date('2026-11-25T01:00:00Z'), now)).toBe(
      'under a day',
    );
    expect(formatOpenFor(detectedAt, now)).toBe('2 days');
  });
});

describe('buildStatusSteps after a reset', () => {
  it('keeps Detected at the detection time when the issue was moved back', () => {
    const steps = buildStatusSteps({ ...base, status: 'Detected' }, [
      { status: 'Detected', at: new Date('2026-11-30T08:00:00Z'), by: 'Ada' },
    ]);
    expect(steps[0]).toMatchObject({ at: detectedAt, by: 'OpsLens' });
  });
});

describe('buildStatusSteps after a reopen (UX audit r3)', () => {
  const events = [
    {
      status: 'InProgress' as const,
      at: new Date('2026-11-23T10:42:00Z'),
      by: 'Tunde',
      from: 'Detected' as const,
    },
    {
      status: 'Resolved' as const,
      at: new Date('2026-11-24T15:05:00Z'),
      by: 'Tunde',
      from: 'InProgress' as const,
    },
    {
      status: 'Acknowledged' as const,
      at: new Date('2026-11-25T08:20:00Z'),
      by: 'Funmi',
      from: 'Resolved' as const,
    },
  ];

  it('keeps steps reached before the move back as earlier, not upcoming', () => {
    const steps = buildStatusSteps(
      {
        ...base,
        status: 'Acknowledged',
        resolvedAt: new Date('2026-11-24T15:05:00Z'),
      },
      events,
    );
    expect(steps.map((s) => s.state)).toEqual([
      'done',
      'skipped',
      'current',
      'earlier',
      'earlier',
    ]);
    expect(steps[4]).toMatchObject({ at: events[1].at, by: 'Tunde' });
  });

  it('leaves a later step blank when no move into it was recorded', () => {
    const steps = buildStatusSteps(
      {
        ...base,
        status: 'Detected',
        resolvedAt: new Date('2026-11-24T15:05:00Z'),
      },
      [],
    );
    expect(steps[4]).toMatchObject({ state: 'upcoming', at: null });
  });

  it('finds the latest move out of Resolved or Dismissed', () => {
    expect(latestReopen('Acknowledged', events)).toMatchObject({
      from: 'Resolved',
      status: 'Acknowledged',
      by: 'Funmi',
    });
    expect(latestReopen('Resolved', events)).toBeNull();
    expect(latestReopen('InProgress', events.slice(0, 2))).toBeNull();
  });
});

describe('describeActivity — owner changes (UX audit item 7)', () => {
  const titles = new Map<string, string>();
  it('names the new owner, or says it was unassigned', () => {
    expect(
      describeActivity(
        {
          action: 'issue.assigned',
          entityId: 'i1',
          newValue: { assigneeId: 'u2', assigneeName: 'Tunde Bello' },
        },
        titles,
      ),
    ).toBe('assigned this to Tunde Bello');
    expect(
      describeActivity(
        {
          action: 'issue.assigned',
          entityId: 'i1',
          newValue: { assigneeId: null, assigneeName: null },
        },
        titles,
      ),
    ).toBe('unassigned this');
  });
});

describe('activityActor', () => {
  it('names the person who acted', () => {
    expect(activityActor({ name: 'Sarah Ops' })).toBe('Sarah Ops');
    expect(activityActor({ name: null })).toBe('A teammate');
  });

  it('never credits OpsLens with a row that has no person', () => {
    expect(activityActor(null)).toBe('Someone');
  });
});
