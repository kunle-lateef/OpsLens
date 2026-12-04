// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AssistantContext } from '@/lib/ai/assistant-context';
import { getMockStructuredOutput } from '@/lib/ai/mock';
import { assistantAnswerOutputSchema } from '@/lib/ai/schemas';
import { buildFacts } from '@/lib/assistant-facts';

import {
  ASSISTANT_TOOL,
  answerQuestion,
  buildAssistantPrompt,
} from './assistant';

vi.mock('@/lib/ai/assistant-context', () => ({
  gatherAssistantContext: vi.fn(),
}));
vi.mock('@/lib/ai/client', () => ({
  AiOutputError: class AiOutputError extends Error {},
  generateStructuredOutput: vi.fn(),
}));

const { gatherAssistantContext } = await import('@/lib/ai/assistant-context');
const { generateStructuredOutput } = await import('@/lib/ai/client');
const mockedContext = vi.mocked(gatherAssistantContext);
const mockedModel = vi.mocked(generateStructuredOutput);

const context: AssistantContext = {
  organizationName: 'Oja Home',
  facts: buildFacts({
    health: { score: 70, version: 1 },
    deliveries: { delayedThisWeek: 14, delayedLastWeek: 9 },
    orders: { thisWeek: 100, lastWeek: 90 },
    complaints: { thisWeek: 6, lastWeek: 2, byCategory: [] },
    invoices: { overdueByCurrency: [], largestOverdue: [] },
    inventory: { lines: 10, atOrBelowReorder: 2, atZero: 0 },
  }),
  issues: [
    {
      ref: 'I1',
      id: 'issue-1',
      title: 'Delivery delays rising',
      severity: 'High',
      status: 'Investigating',
      confidence: 'Medium',
      summary: 'Delays rose for two weeks.',
      rootCause: null,
      pendingRecommendations: ['Review Supplier A'],
    },
  ],
};

beforeEach(() => {
  mockedContext.mockReset().mockResolvedValue(context);
  mockedModel.mockReset();
});

describe('buildAssistantPrompt', () => {
  it('lists facts and issues by ref', () => {
    const prompt = buildAssistantPrompt('Why are deliveries late?', context);
    expect(prompt).toContain('Question: Why are deliveries late?');
    expect(prompt).toMatch(/^F2 \| Late deliveries, last 7 days: 14/m);
    expect(prompt).toMatch(/^I1 \| Delivery delays rising \[High severity/m);
    expect(prompt).toContain('Pending suggestions: Review Supplier A.');
  });
});

describe('the mock fixture', () => {
  it('passes the same validation as a real answer', async () => {
    const prompt = buildAssistantPrompt('Why are deliveries late?', context);
    const raw = getMockStructuredOutput(ASSISTANT_TOOL, prompt);
    expect(assistantAnswerOutputSchema.safeParse(raw).success).toBe(true);
    mockedModel.mockResolvedValue(raw);
    const result = await answerQuestion('org-1', 'Why are deliveries late?');
    expect(result.ok).toBe(true);
  });
});

describe('answerQuestion', () => {
  it('returns the resolved answer', async () => {
    mockedModel.mockResolvedValue({
      kind: 'answered',
      answer: 'Late deliveries are up.',
      measured: ['F2'],
      likelyWhy: null,
      notSure: null,
      nextStep: { text: 'Review the supplier.', issueRef: 'I1' },
      suggestions: [],
    });
    const result = await answerQuestion('org-1', 'Why?');
    expect(result.ok && result.answer.measured[0].value).toBe('14');
    expect(result.ok && result.answer.nextStep?.issue?.id).toBe('issue-1');
  });

  it('rejects output that fails the schema or cites unknown refs', async () => {
    mockedModel.mockResolvedValue({ kind: 'answered', answer: 'Up.' });
    expect(await answerQuestion('org-1', 'Why?')).toEqual({
      ok: false,
      code: 'INVALID_ANSWER',
    });

    mockedModel.mockResolvedValue({
      kind: 'answered',
      answer: 'Up.',
      measured: ['F99'],
      likelyWhy: null,
      notSure: null,
      nextStep: null,
      suggestions: [],
    });
    expect(await answerQuestion('org-1', 'Why?')).toEqual({
      ok: false,
      code: 'INVALID_ANSWER',
    });
  });

  it('reports a context or model failure', async () => {
    mockedContext.mockRejectedValueOnce(new Error('db down'));
    expect(await answerQuestion('org-1', 'Why?')).toEqual({
      ok: false,
      code: 'CONTEXT_UNAVAILABLE',
    });
    mockedModel.mockRejectedValueOnce(new Error('network'));
    expect(await answerQuestion('org-1', 'Why?')).toEqual({
      ok: false,
      code: 'AI_UNAVAILABLE',
    });
  });
});

describe('assistantAnswerOutputSchema', () => {
  const base = {
    answer: null,
    measured: [],
    likelyWhy: null,
    notSure: null,
    nextStep: null,
    suggestions: [],
  };

  it('needs evidence for an answer and none for a refusal', () => {
    const ok = (value: unknown) =>
      assistantAnswerOutputSchema.safeParse(value).success;
    expect(ok({ ...base, kind: 'answered', answer: 'Up.' })).toBe(false);
    expect(
      ok({ ...base, kind: 'answered', answer: 'Up.', measured: ['F1'] }),
    ).toBe(true);
    expect(ok({ ...base, kind: 'insufficient' })).toBe(false);
    expect(
      ok({
        ...base,
        kind: 'insufficient',
        notSure: { text: 'No stock list.', dataGap: true },
      }),
    ).toBe(true);
    expect(
      ok({
        ...base,
        kind: 'out_of_scope',
        suggestions: ['Which invoices are overdue?'],
      }),
    ).toBe(true);
    expect(
      ok({
        ...base,
        kind: 'too_broad',
        suggestions: ['Stock'],
        measured: ['F1'],
      }),
    ).toBe(false);
    expect(
      ok({ ...base, kind: 'answered', answer: 'Up.', measured: ['14'] }),
    ).toBe(false);
  });
});
