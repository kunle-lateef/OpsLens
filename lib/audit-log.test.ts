import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

const { auditFiltersQuery, dayKey, describeAuditEntry, parseAuditFilters } =
  await import('./audit-log');

const entry = (action: string, rest: Record<string, unknown> = {}) => ({
  action,
  previousValue: null,
  newValue: null,
  metadata: null,
  ...rest,
});

describe('parseAuditFilters', () => {
  it('defaults to everyone, all actions, last 7 days', () => {
    expect(parseAuditFilters({})).toEqual({
      person: null,
      category: null,
      days: 7,
    });
  });

  it('ignores values it does not recognise', () => {
    expect(parseAuditFilters({ action: 'drop table', days: '365' })).toEqual({
      person: null,
      category: null,
      days: 7,
    });
  });

  it('round-trips through the CSV query string', () => {
    const filters = parseAuditFilters({
      person: 'u1',
      action: 'members',
      days: '30',
    });
    expect(
      parseAuditFilters(
        Object.fromEntries(new URLSearchParams(auditFiltersQuery(filters))),
      ),
    ).toEqual(filters);
  });
});

describe('describeAuditEntry', () => {
  it('describes status changes with the issue status label', () => {
    expect(
      describeAuditEntry(
        entry('issue.status_changed', { newValue: { status: 'InProgress' } }),
      ),
    ).toBe('moved an issue to In progress');
  });

  it('names the suggested next step a decision was on', () => {
    expect(
      describeAuditEntry(
        entry('recommendation.decided', { newValue: { status: 'Modified' } }),
        'Reroute via Apapa',
      ),
    ).toBe('marked “Reroute via Apapa” as modified');
  });

  it('describes member changes', () => {
    expect(
      describeAuditEntry(
        entry('member.role_changed', {
          previousValue: { role: 'Viewer' },
          newValue: { role: 'Analyst' },
          metadata: { name: 'Tunde' },
        }),
      ),
    ).toBe('changed Tunde’s role from Viewer to Analyst');
    expect(
      describeAuditEntry(
        entry('member.removed', { metadata: { name: 'Tunde' } }),
      ),
    ).toBe('removed Tunde');
    expect(
      describeAuditEntry(
        entry('member.invited', {
          newValue: { email: 'a@b.co', role: 'Viewer' },
        }),
      ),
    ).toBe('invited a@b.co as Viewer');
  });
});

describe('dayKey', () => {
  it('uses the workspace time zone, not UTC', () => {
    expect(dayKey(new Date('2026-12-07T23:30:00Z'), 'Africa/Lagos')).toBe(
      '2026-12-08',
    );
    expect(dayKey(new Date('2026-12-07T23:30:00Z'), 'UTC')).toBe('2026-12-07');
  });
});
