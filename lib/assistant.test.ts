import { describe, expect, it } from 'vitest';

import type { AssistantAnswerOutput } from '@/lib/ai/schemas';

import {
  answerPlainText,
  answerSources,
  issueQuestions,
  resolveAnswerRefs,
  starterQuestions,
  type Fact,
} from './assistant';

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

describe('starterQuestions', () => {
  it('builds questions from issue titles and tops up with examples', () => {
    expect(starterQuestions(['Delivery delays rising.'])).toEqual([
      'What’s behind “Delivery delays rising”?',
      'Why are deliveries late this week?',
      'Which invoices are overdue?',
    ]);
    expect(starterQuestions([])).toHaveLength(3);
  });

  it('shortens long titles', () => {
    const [question] = starterQuestions(['x'.repeat(120)]);
    expect(question.length).toBeLessThanOrEqual(90);
    expect(question).toContain('…');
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
