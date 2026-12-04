import { describe, expect, it } from 'vitest';

import {
  countByFilter,
  departmentForInsightType,
  issueRowMeta,
  issuesHref,
  parseIssuesQuery,
  sortIssues,
  type FeedIssue,
} from '@/lib/issues-feed';

function issue(overrides: Partial<FeedIssue>): FeedIssue {
  return {
    id: 'i',
    title: 'Issue',
    severity: 'Medium',
    status: 'Detected',
    priorityScore: null,
    impactAmount: null,
    impactCurrency: null,
    detectedAt: new Date('2026-11-24T05:00:00Z'),
    assigneeId: null,
    insightType: 'DELIVERY_DELAYED',
    confidence: 'Medium',
    ...overrides,
  };
}

describe('parseIssuesQuery', () => {
  it('falls back to the defaults for missing or unknown values', () => {
    expect(parseIssuesQuery({ view: 'nope', sort: 'random' })).toEqual({
      view: 'open',
      filter: null,
      sort: 'priority',
      selected: null,
    });
  });

  it('reads every recognised value', () => {
    expect(
      parseIssuesQuery({
        view: 'closed',
        filter: 'logistics',
        sort: 'impact',
        issue: 'abc',
      }),
    ).toEqual({
      view: 'closed',
      filter: 'logistics',
      sort: 'impact',
      selected: 'abc',
    });
  });
});

describe('issuesHref', () => {
  const base = parseIssuesQuery({});

  it('keeps the plain view at /issues', () => {
    expect(issuesHref(base, {})).toBe('/issues');
  });

  it('keeps other choices when one changes', () => {
    const current = parseIssuesQuery({ filter: 'finance', sort: 'newest' });
    expect(issuesHref(current, { selected: 'x' })).toBe(
      '/issues?filter=finance&sort=newest&issue=x',
    );
  });

  it('drops the selected issue when the list itself changes', () => {
    const current = parseIssuesQuery({ issue: 'x' });
    expect(issuesHref(current, { filter: 'mine' })).toBe('/issues?filter=mine');
  });
});

describe('departmentForInsightType', () => {
  it('maps known types and leaves unknown ones out', () => {
    expect(departmentForInsightType('SUPPLIER_DELAY')).toBe('Inventory');
    expect(departmentForInsightType('INVOICE_OVERDUE')).toBe('Finance');
    expect(departmentForInsightType('SOMETHING_NEW')).toBeNull();
  });
});

describe('countByFilter', () => {
  it('counts each quick filter independently', () => {
    const counts = countByFilter(
      [
        issue({ severity: 'Critical', assigneeId: 'me' }),
        issue({ severity: 'High', insightType: 'INVOICE_OVERDUE' }),
        issue({ severity: 'Low', insightType: 'COMPLAINT_CREATED' }),
      ],
      'me',
    );
    expect(counts).toMatchObject({
      'critical-high': 2,
      mine: 1,
      unassigned: 2,
      logistics: 1,
      finance: 1,
      customer: 1,
      inventory: 0,
    });
  });
});

describe('sortIssues', () => {
  const older = new Date('2026-11-01T00:00:00Z');
  const a = issue({ id: 'a', priorityScore: 10, impactAmount: null });
  const b = issue({ id: 'b', priorityScore: null, impactAmount: 500 });
  const c = issue({
    id: 'c',
    priorityScore: 50,
    impactAmount: 100,
    detectedAt: older,
  });

  it('puts unscored issues last when sorting by priority', () => {
    expect(sortIssues([a, b, c], 'priority').map((i) => i.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('puts issues without an impact estimate last when sorting by impact', () => {
    expect(sortIssues([a, b, c], 'impact').map((i) => i.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
  });

  it('sorts newest first', () => {
    expect(sortIssues([c, a], 'newest').map((i) => i.id)).toEqual(['a', 'c']);
  });
});

describe('issueRowMeta', () => {
  it('leads with the detection date and the status', () => {
    expect(issueRowMeta(issue({ status: 'InProgress' }), 'Africa/Lagos')).toBe(
      'Detected 24 Nov · In progress',
    );
  });

  it('leads with the caveat when evidence is weak', () => {
    expect(issueRowMeta(issue({ confidence: 'Low' }), 'UTC')).toBe(
      'Low confidence · Needs review',
    );
    expect(
      issueRowMeta(issue({ confidence: 'InsufficientEvidence' }), 'UTC'),
    ).toBe('Not enough evidence · Needs review');
  });
});
