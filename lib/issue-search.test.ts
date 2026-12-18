import { describe, expect, it } from 'vitest';
import { IssueSeverity, IssueStatus } from '@prisma/client';

import { describeMatch, rankResults, snippetAround } from '@/lib/issue-search';

function issue(over: Partial<Parameters<typeof describeMatch>[0]> = {}) {
  return {
    id: 'i1',
    title: 'Delivery delays have increased',
    description: null,
    severity: IssueSeverity.High,
    status: IssueStatus.Detected,
    priorityScore: 50,
    detectedAt: new Date('2026-09-02'),
    insight: {
      summary: 'Late deliveries rose in week two.',
      rootCauseNarrative: 'Orders fulfilled through Supplier A slowed down.',
      evidence: [{ description: 'Supplier A response time slowed' }],
    },
    recommendations: [
      { title: 'Review the carrier contract', description: null },
    ],
    ...over,
  };
}

describe('describeMatch', () => {
  it('needs no snippet when the title matches', () => {
    expect(describeMatch(issue(), 'DELAYS')).toEqual({
      matchedIn: null,
      snippet: null,
    });
  });

  it('names the first part of the issue a person would read', () => {
    expect(describeMatch(issue(), 'supplier')?.matchedIn).toBe('Likely cause');
    expect(describeMatch(issue(), 'week two')?.matchedIn).toBe('Summary');
    expect(describeMatch(issue(), 'carrier')?.matchedIn).toBe(
      'Suggested next step',
    );
  });

  it('falls through to evidence', () => {
    const noCause = issue({
      insight: { ...issue().insight, rootCauseNarrative: null },
    });
    expect(describeMatch(noCause, 'response time')).toEqual({
      matchedIn: 'Evidence',
      snippet: 'Supplier A response time slowed',
    });
  });

  it('returns null when nothing matches', () => {
    expect(describeMatch(issue(), 'refund')).toBeNull();
  });
});

describe('snippetAround', () => {
  it('cuts long text at word edges, with ellipses', () => {
    const text = `${'alpha '.repeat(20)}Supplier A ${'omega '.repeat(20)}`;
    const snippet = snippetAround(text, 'supplier', 12)!;
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippet).toContain('Supplier A');
    expect(snippet).toBe('…alpha Supplier A omega…');
  });

  it('returns null when the words are not there', () => {
    expect(snippetAround('nothing here', 'supplier')).toBeNull();
  });
});

describe('rankResults', () => {
  it('puts open issues first, then by priority, then newest', () => {
    const ranked = rankResults([
      {
        id: 'closed',
        status: IssueStatus.Resolved,
        priorityScore: 99,
        detectedAt: new Date('2026-09-05'),
      },
      {
        id: 'low',
        status: IssueStatus.Detected,
        priorityScore: 10,
        detectedAt: new Date('2026-09-05'),
      },
      {
        id: 'high',
        status: IssueStatus.Detected,
        priorityScore: 80,
        detectedAt: new Date('2026-09-01'),
      },
      {
        id: 'none',
        status: IssueStatus.Acknowledged,
        priorityScore: null,
        detectedAt: new Date('2026-09-06'),
      },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['high', 'low', 'none', 'closed']);
  });
});
