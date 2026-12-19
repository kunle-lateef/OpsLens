import { describe, expect, it } from 'vitest';

import type { AssistantAnswerOutput } from '@/lib/ai/schemas';

import {
  answerPlainText,
  answerSources,
  issueQuestions,
  resolveAnswerRefs,
  starterQuestions,
  dataQuestions,
  type Fact,
} from './assistant';
import type { AssistantCounts } from './assistant-facts';

const facts: Fact[] = [
  {
    ref: 'F1',
    label: 'Late deliveries, last 7 days',
    value: '14',
    baseline: '9 the 7 days before',
    source: 'Deliveries',
    href: '/data',
  },
  {
    ref: 'F2',
    label: 'Complaints, last 7 days',
    value: '6',
    baseline: '2 the 7 days before',
    source: 'Complaints',
    href: '/data',
  },
];
const issues = [{ ref: 'I1', id: 'issue-1', title: 'Delivery delays rising' }];

const output: AssistantAnswerOutput = {
  kind: 'answered',
  answer: 'Late deliveries are up on last week.',
  measured: ['F1', 'F2', 'F1'],
  likelyWhy: {
    text: 'A supplier slowdown is a likely contributing factor.',
    confidence: 'Medium',
    basis: 'timing matches, cause not proven',
  },
  notSure: { text: 'Some rows lack a delivered date.', dataGap: true },
  nextStep: { text: 'Ask the supplier for a date.', issueRef: 'I1' },
  suggestions: [],
};

describe('resolveAnswerRefs', () => {
  it('swaps refs for OpsLens’s own facts and issues, once each', () => {
    const result = resolveAnswerRefs(output, facts, issues);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.answer.measured.map((f) => f.value)).toEqual(['14', '6']);
    expect(result.answer.nextStep?.issue).toEqual({
      id: 'issue-1',
      title: 'Delivery delays rising',
    });
    expect(result.answer.notSure).toEqual({
      text: 'Some rows lack a delivered date.',
      dataLink: true,
    });
  });

  it('rejects the whole answer when any ref was not offered', () => {
    expect(
      resolveAnswerRefs({ ...output, measured: ['F1', 'F9'] }, facts, issues),
    ).toEqual({ ok: false, unknownRefs: ['F9'] });
    expect(
      resolveAnswerRefs(
        { ...output, nextStep: { text: 'x', issueRef: 'I4' } },
        facts,
        issues,
      ),
    ).toEqual({ ok: false, unknownRefs: ['I4'] });
  });

  it('keeps a next step with no issue', () => {
    const result = resolveAnswerRefs(
      { ...output, nextStep: { text: 'Check stock.', issueRef: null } },
      facts,
      issues,
    );
    expect(result.ok && result.answer.nextStep).toEqual({
      text: 'Check stock.',
      issue: null,
    });
  });
});

describe('answerSources / answerPlainText', () => {
  it('lists distinct sources and writes every part out', () => {
    const result = resolveAnswerRefs(output, facts, issues);
    if (!result.ok) throw new Error('expected ok');
    expect(answerSources(result.answer)).toEqual(['Deliveries', 'Complaints']);
    const text = answerPlainText(result.answer);
    expect(text).toContain(
      'Measured: Late deliveries, last 7 days: 14 (9 the 7 days before) [Deliveries]',
    );
    expect(text).toContain('Likely why (Medium)');
    expect(text).toContain('Suggested next step: Ask the supplier for a date.');
  });
});

// Figures with nothing worth asking about: no rise, no overdue, no low stock.
const quiet: AssistantCounts = {
  health: { score: null, version: null },
  deliveries: { delayedThisWeek: 2, delayedLastWeek: 2 },
  orders: { thisWeek: 10, lastWeek: 10 },
  complaints: { thisWeek: 1, lastWeek: 1, byCategory: [] },
  invoices: { overdueByCurrency: [], largestOverdue: [] },
  inventory: { lines: 5, atOrBelowReorder: 0, atZero: 0 },
  recordsThrough: [],
};

describe('starterQuestions (UX audit a3)', () => {
  it('puts the top issue first, then what the figures show', () => {
    expect(
      starterQuestions(['Delivery delays rising.', 'Stock-outs'], {
        ...quiet,
        deliveries: { delayedThisWeek: 14, delayedLastWeek: 6 },
        complaints: {
          ...quiet.complaints,
          byCategory: [{ category: 'Damaged items', count: 9 }],
        },
      }),
    ).toEqual([
      'What’s behind “Delivery delays rising”?',
      'Why did late deliveries rise this week?',
      'Why are customers complaining about damaged items?',
    ]);
  });

  it('fills spare slots with more issues, never fixed examples', () => {
    expect(starterQuestions(['A', 'B', 'C'], quiet)).toEqual([
      'What’s behind “A”?',
      'What’s behind “B”?',
      'What’s behind “C”?',
    ]);
    expect(starterQuestions([], quiet)).toEqual([]);
  });

  it('shortens long titles', () => {
    const [question] = starterQuestions(['x'.repeat(120)], quiet);
    expect(question.length).toBeLessThanOrEqual(90);
    expect(question).toContain('…');
  });
});

describe('dataQuestions', () => {
  it('needs at least 3 more and a quarter more to call it a rise', () => {
    const late = (now: number, before: number) =>
      dataQuestions({
        ...quiet,
        deliveries: { delayedThisWeek: now, delayedLastWeek: before },
      });
    expect(late(5, 2)).toEqual(['Why did late deliveries rise this week?']);
    expect(late(4, 2)).toEqual([]); // only 2 more
    expect(late(23, 20)).toEqual([]); // 3 more, but not a quarter more
  });

  it('asks why orders are down only when they fell by the same rule', () => {
    expect(
      dataQuestions({ ...quiet, orders: { thisWeek: 6, lastWeek: 10 } }),
    ).toEqual(['Why are orders down this week?']);
    expect(
      dataQuestions({ ...quiet, orders: { thisWeek: 10, lastWeek: 6 } }),
    ).toEqual([]);
  });

  it('needs 3 complaints in a category to ask about it', () => {
    const byCategory = (count: number) =>
      dataQuestions({
        ...quiet,
        complaints: {
          ...quiet.complaints,
          byCategory: [{ category: 'Late delivery', count }],
        },
      });
    expect(byCategory(3)).toEqual([
      'Why are customers complaining about late delivery?',
    ]);
    expect(byCategory(2)).toEqual([]);
  });

  it('asks about overdue invoices and low stock only when there are some', () => {
    expect(
      dataQuestions({
        ...quiet,
        invoices: {
          overdueByCurrency: [{ currency: 'USD', amount: 175, count: 5 }],
          largestOverdue: [],
        },
        inventory: { lines: 5, atOrBelowReorder: 1, atZero: 0 },
      }),
    ).toEqual([
      'Who owes the most on overdue invoices?',
      'Is stock running low anywhere?',
    ]);
    expect(dataQuestions(quiet)).toEqual([]);
  });
});

describe('issueQuestions', () => {
  it('asks about the pending suggestion when there is one', () => {
    expect(
      issueQuestions({ pendingRecommendation: 'Review Supplier A.' }),
    ).toEqual([
      'Why is this happening?',
      'What should I weigh before deciding on “Review Supplier A”?',
      'Is this getting better or worse?',
    ]);
    expect(issueQuestions({ pendingRecommendation: null })[1]).toBe(
      'What would make OpsLens more sure about this?',
    );
  });
});
