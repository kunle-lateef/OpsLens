import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  organization: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  operationalEvent: { count: vi.fn() },
  notification: { create: vi.fn() },
}));
vi.mock('@/lib/db', () => ({ db }));
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn() },
}));

const {
  dueWeek,
  nextReport,
  notifyWeeklyReport,
  skippedWeeks,
  startDueWeeklyReports,
} = await import('./weekly-report-schedule');

const LAGOS = 'Africa/Lagos'; // UTC+1 all year
// Monday 21 Dec 2026, 06:10 in Lagos.
const MONDAY = new Date('2026-12-21T05:10:00Z');
const WEEK = {
  start: new Date('2026-12-13T23:00:00Z'),
  end: new Date('2026-12-20T23:00:00Z'),
};

describe('dueWeek', () => {
  it('covers the Monday to Sunday before', () => {
    expect(dueWeek(MONDAY, LAGOS)).toMatchObject(WEEK);
  });

  it('waits where it is still Sunday, then catches up the next day', () => {
    // 21:10 on Sunday in Los Angeles: only the week before has finished.
    expect(dueWeek(MONDAY, 'America/Los_Angeles')).toBeNull();
    expect(
      dueWeek(new Date('2026-12-22T05:10:00Z'), 'America/Los_Angeles'),
    ).toMatchObject({ end: new Date('2026-12-21T08:00:00Z') });
  });

  it('gives up by Thursday rather than writing a stale report', () => {
    expect(dueWeek(new Date('2026-12-23T05:10:00Z'), LAGOS)).not.toBeNull();
    expect(dueWeek(new Date('2026-12-24T05:10:00Z'), LAGOS)).toBeNull();
  });

  it('keeps to local midnights across a clock change', () => {
    // London clocks go forward on Sunday 29 March 2026.
    expect(
      dueWeek(new Date('2026-03-30T05:10:00Z'), 'Europe/London'),
    ).toMatchObject({
      start: new Date('2026-03-23T00:00:00Z'),
      end: new Date('2026-03-29T23:00:00Z'),
    });
  });
});

describe('nextReport', () => {
  it('is today on a Monday that has not been handled', () => {
    expect(nextReport(MONDAY, LAGOS, null)).toMatchObject({
      on: WEEK.end,
      week: WEEK,
    });
  });

  it('is next Monday once handled, or later in the week', () => {
    const next = {
      on: new Date('2026-12-27T23:00:00Z'),
      week: { start: WEEK.end, end: new Date('2026-12-27T23:00:00Z') },
    };
    expect(nextReport(MONDAY, LAGOS, WEEK.end)).toMatchObject(next);
    expect(
      nextReport(new Date('2026-12-27T20:00:00Z'), LAGOS, WEEK.end),
    ).toMatchObject(next);
  });
});

describe('startDueWeeklyReports', () => {
  const start = vi.fn();
  const org = { id: 'org-1', timezone: LAGOS, weeklyReportThrough: null };

  beforeEach(() => {
    vi.resetAllMocks();
    db.organization.findMany.mockResolvedValue([org]);
    db.organization.updateMany.mockResolvedValue({ count: 1 });
    db.operationalEvent.count.mockResolvedValue(5);
  });

  it('claims the week, then starts the report', async () => {
    const summary = await startDueWeeklyReports(MONDAY, start);
    expect(summary).toEqual({ started: 1, skipped: 0, failed: 0 });
    expect(start).toHaveBeenCalledWith(
      'org-1',
      WEEK.start.toISOString(),
      WEEK.end.toISOString(),
    );
    expect(db.organization.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      start.mock.invocationCallOrder[0],
    );
    expect(db.organization.findMany.mock.calls[0][0].where).toEqual({
      weeklyReportEnabled: true,
    });
  });

  it('starts nothing when the week is already claimed', async () => {
    db.organization.updateMany.mockResolvedValue({ count: 0 });
    await startDueWeeklyReports(MONDAY, start);
    expect(start).not.toHaveBeenCalled();
    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it('skips an empty week and says so once, when records stop', async () => {
    db.operationalEvent.count.mockResolvedValueOnce(0).mockResolvedValueOnce(3);
    const summary = await startDueWeeklyReports(MONDAY, start);
    expect(summary.skipped).toBe(1);
    expect(start).not.toHaveBeenCalled();
    expect(db.notification.create.mock.calls[0][0].data).toMatchObject({
      organizationId: 'org-1',
      message:
        'No weekly report for 14–20 Dec. No new records came in. Import your latest files to get the next one.',
    });
  });

  it('stays quiet when the week before was empty too', async () => {
    db.operationalEvent.count.mockResolvedValue(0);
    await startDueWeeklyReports(MONDAY, start);
    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it('gives the week back when a start fails, and carries on', async () => {
    db.organization.findMany.mockResolvedValue([org, { ...org, id: 'org-2' }]);
    start.mockRejectedValueOnce(new Error('down'));
    const summary = await startDueWeeklyReports(MONDAY, start);
    expect(summary).toEqual({ started: 1, skipped: 0, failed: 1 });
    expect(db.organization.updateMany).toHaveBeenCalledWith({
      where: { id: 'org-1', weeklyReportThrough: WEEK.end },
      data: { weeklyReportThrough: null },
    });
  });
});

describe('skippedWeeks', () => {
  beforeEach(() => vi.resetAllMocks());

  it('lists empty weeks without a report, only in this organization', async () => {
    const day = 24 * 60 * 60 * 1000;
    const weekAgo = (n: number) => ({
      start: new Date(WEEK.start.getTime() - n * 7 * day),
      end: new Date(WEEK.end.getTime() - n * 7 * day),
    });
    // Newest and two weeks before it have no report; only the newest is
    // empty. The other had records but its report failed.
    db.operationalEvent.count.mockResolvedValueOnce(0).mockResolvedValueOnce(4);
    const result = await skippedWeeks(
      'org-1',
      LAGOS,
      WEEK.end,
      [weekAgo(1), weekAgo(3)],
      12,
    );
    expect(result).toEqual([expect.objectContaining(WEEK)]);
    for (const [query] of db.operationalEvent.count.mock.calls) {
      expect(query.where.organizationId).toBe('org-1');
    }
  });

  it('lists nothing before the schedule has run', async () => {
    expect(await skippedWeeks('org-1', LAGOS, null, [WEEK], 12)).toEqual([]);
  });
});

describe('notifyWeeklyReport', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.organization.findUniqueOrThrow.mockResolvedValue({ timezone: LAGOS });
  });

  it('links to the finished report', async () => {
    await notifyWeeklyReport('org-1', WEEK, 'r1');
    expect(db.notification.create.mock.calls[0][0].data).toMatchObject({
      message: 'Your weekly report is ready · 14–20 Dec',
      linkUrl: '/reports/r1',
    });
  });

  it('says so when it could not be written', async () => {
    await notifyWeeklyReport('org-1', WEEK, null);
    expect(db.notification.create.mock.calls[0][0].data).toMatchObject({
      severity: 'Medium',
      linkUrl: '/reports',
      message: expect.stringContaining('couldn’t be written'),
    });
  });
});
