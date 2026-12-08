import { describe, expect, it, vi } from 'vitest';

const mockDb = { organization: { updateMany: vi.fn() } };
vi.mock('@/lib/db', () => ({ db: mockDb }));

const { addMonths, startNewCycleIfDue, usageCycle, usageFor } =
  await import('./usage');

const d = (iso: string) => new Date(iso);

describe('addMonths', () => {
  it('clamps to the end of a shorter month', () => {
    expect(addMonths(d('2026-01-31T00:00:00Z'), 1)).toEqual(
      d('2026-02-28T00:00:00Z'),
    );
    expect(addMonths(d('2026-11-15T09:00:00Z'), 2)).toEqual(
      d('2027-01-15T09:00:00Z'),
    );
  });
});

describe('usageCycle', () => {
  const start = d('2026-11-01T00:00:00Z');

  it('is the stored cycle while it is still running', () => {
    expect(usageCycle(start, d('2026-11-30T23:59:59Z'))).toEqual({
      start,
      end: d('2026-12-01T00:00:00Z'),
    });
  });

  it('moves on whole months once a cycle ends, even after a gap', () => {
    expect(usageCycle(start, d('2026-12-01T00:00:00Z')).start).toEqual(
      d('2026-12-01T00:00:00Z'),
    );
    expect(usageCycle(start, d('2027-03-10T00:00:00Z'))).toEqual({
      start: d('2027-03-01T00:00:00Z'),
      end: d('2027-04-01T00:00:00Z'),
    });
  });

  it('does not overshoot when now is earlier in its month than the anchor day', () => {
    const anchor = d('2026-10-20T00:00:00Z');
    expect(usageCycle(anchor, d('2026-12-05T00:00:00Z'))).toEqual({
      start: d('2026-11-20T00:00:00Z'),
      end: d('2026-12-20T00:00:00Z'),
    });
  });
});

describe('usageFor', () => {
  const org = {
    usageCount: 138,
    usageQuota: 300,
    billingCycleStart: d('2026-11-01T00:00:00Z'),
  };

  it('reports the stored count during the cycle', () => {
    expect(usageFor(org, d('2026-11-20T00:00:00Z')).used).toBe(138);
  });

  it('reports 0 once the stored cycle has ended, before any reset is written', () => {
    expect(usageFor(org, d('2026-12-02T00:00:00Z')).used).toBe(0);
  });
});

describe('startNewCycleIfDue', () => {
  const org = {
    id: 'org',
    usageCount: 300,
    usageQuota: 300,
    billingCycleStart: d('2026-11-01T00:00:00Z'),
  };

  it('writes nothing while the cycle is still running', async () => {
    mockDb.organization.updateMany.mockClear();
    await startNewCycleIfDue(org, d('2026-11-20T00:00:00Z'));
    expect(mockDb.organization.updateMany).not.toHaveBeenCalled();
  });

  it('resets the count, guarded on the old start so a race resets once', async () => {
    mockDb.organization.updateMany.mockClear();
    const usage = await startNewCycleIfDue(org, d('2026-12-03T00:00:00Z'));
    expect(usage.used).toBe(0);
    expect(mockDb.organization.updateMany).toHaveBeenCalledWith({
      where: { id: 'org', billingCycleStart: org.billingCycleStart },
      data: { usageCount: 0, billingCycleStart: d('2026-12-01T00:00:00Z') },
    });
  });
});
