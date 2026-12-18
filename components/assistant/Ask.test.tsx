import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { submitFeedback } from '@/app/(dashboard)/assistant/actions';
import type { AssistantResponse, StoredAnswer } from '@/lib/assistant';
import { dataTypeByKey } from '@/lib/data-sources';
import type { SourceSummary } from '@/lib/data-sources-data';

import { AnswerCoverage } from './AnswerCoverage';
import { AnswerView } from './AnswerView';
import { AskView } from './AskView';
import { IssueAskPanel } from './IssueAskPanel';

vi.mock('@/app/(dashboard)/assistant/actions', () => ({
  submitFeedback: vi.fn(),
}));
const mockedFeedback = vi.mocked(submitFeedback);

const answered: StoredAnswer = {
  version: 1,
  kind: 'answered',
  answer: 'Late deliveries rose on last week.',
  measured: [
    {
      ref: 'F1',
      label: 'Late deliveries, last 7 days',
      value: '142',
      baseline: '109 the 7 days before',
      source: 'Deliveries',
      href: '/data',
    },
  ],
  likelyWhy: {
    text: 'A missed restock is a likely contributing factor.',
    confidence: 'Medium',
    basis: 'timing matches, cause not proven',
  },
  notSure: { text: '18% of rows have no delivered date.', dataLink: true },
  nextStep: {
    text: 'Decide on the reorder suggestion.',
    issue: { id: 'issue-1', title: 'Stock-outs at Ikeja DC' },
  },
  suggestions: [],
};

function respond(body: AssistantResponse) {
  return vi.fn().mockResolvedValue({ json: async () => body });
}

describe('AskView', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function renderAsk(initialQuestion?: string) {
    render(
      <AskView
        organizationName="Oja Home"
        starterQuestions={['What’s behind “Stock-outs”?']}
        initialQuestion={initialQuestion}
        coverage={<p>coverage list</p>}
      />,
    );
  }

  it('starts with the composer, starter questions and coverage', () => {
    renderAsk();
    expect(
      screen.getByRole('heading', { name: 'Ask about your operations' }),
    ).toBeInTheDocument();
    expect(screen.getByText('coverage list')).toBeInTheDocument();
    expect(
      screen.getByText(/Answers use only Oja Home’s imported data/),
    ).toBeInTheDocument();
  });

  it('pre-fills a seeded question without sending it', () => {
    global.fetch = vi.fn();
    renderAsk('Why is "Stock-outs" happening?');
    expect(screen.getByLabelText('Your question')).toHaveValue(
      'Why is "Stock-outs" happening?',
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('asks a starter question and shows the answer', async () => {
    global.fetch = respond({
      ok: true,
      data: { interactionId: 'int-1', answer: answered },
    });
    renderAsk();
    fireEvent.click(
      screen.getByRole('button', { name: 'What’s behind “Stock-outs”?' }),
    );

    expect(screen.getByRole('status')).toHaveTextContent('Thinking…');
    expect(
      await screen.findByText('Late deliveries rose on last week.'),
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/assistant',
      expect.objectContaining({
        body: JSON.stringify({ question: 'What’s behind “Stock-outs”?' }),
      }),
    );
    expect(
      screen.getByPlaceholderText('Ask another question'),
    ).toBeInTheDocument();
  });

  it('offers Try again on a failure but not on a rate limit', async () => {
    global.fetch = respond({
      ok: false,
      error: {
        code: 'CONTEXT_UNAVAILABLE',
        message: 'Couldn’t load your operational data. Please try again.',
      },
    });
    renderAsk();
    fireEvent.click(
      screen.getByRole('button', { name: 'What’s behind “Stock-outs”?' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t load your operational data.',
    );
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();

    global.fetch = respond({
      ok: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many questions. Try again in a minute.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('Too many questions. Try again in a minute.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument();
  });

  it('says it couldn’t reach the assistant when the request fails', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('offline'));
    renderAsk();
    fireEvent.click(
      screen.getByRole('button', { name: 'What’s behind “Stock-outs”?' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t reach the AI Assistant.',
    );
  });
});

describe('AnswerView', () => {
  beforeEach(() => mockedFeedback.mockReset());

  function renderAnswer(answer: StoredAnswer, onAsk = vi.fn()) {
    render(
      <AnswerView
        question="Why are deliveries late this week?"
        askedAt="07:31"
        answer={answer}
        interactionId="int-1"
        organizationName="Oja Home"
        onAsk={onAsk}
      />,
    );
    return onAsk;
  }

  it('shows the three parts, sources and the next step', () => {
    renderAnswer(answered);
    expect(screen.getByText('Asked 07:31 · from 1 source')).toBeInTheDocument();
    expect(screen.getByText('Confidence: Medium')).toBeInTheDocument();
    expect(screen.getByText('142')).toBeInTheDocument();
    expect(screen.getByText('109 the 7 days before')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deliveries' })).toHaveAttribute(
      'href',
      '/data',
    );
    expect(
      screen.getByText('Confidence: Medium · timing matches, cause not proven'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Check Your data' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Open the issue/ }),
    ).toHaveAttribute('href', '/issues/issue-1');
  });

  it('records feedback once chosen', async () => {
    mockedFeedback.mockResolvedValue({ ok: true, data: null });
    renderAnswer(answered);
    fireEvent.click(screen.getByRole('button', { name: 'Incorrect' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Incorrect' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(mockedFeedback).toHaveBeenCalledWith({
      targetType: 'AIInteraction',
      targetId: 'int-1',
      type: 'Incorrect',
    });
    expect(screen.getByText('Thanks — noted.')).toBeInTheDocument();
  });

  it('says plainly when there isn’t enough evidence', () => {
    renderAnswer({
      ...answered,
      kind: 'insufficient',
      answer: 'Lead times are known for one supplier.',
      measured: [],
      likelyWhy: null,
      notSure: { text: 'No stock list from that supplier.', dataLink: false },
      nextStep: null,
    });
    expect(
      screen.getByText('Confidence: Insufficient evidence'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'I don’t have enough reliable evidence to answer this yet.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'What’s missing' }),
    ).toBeInTheDocument();
  });

  it('turns suggestions into questions for out-of-scope and broad asks', () => {
    const onAsk = renderAnswer({
      ...answered,
      kind: 'too_broad',
      answer: null,
      measured: [],
      likelyWhy: null,
      notSure: null,
      nextStep: null,
      suggestions: ['Late deliveries', 'Money owed'],
    });
    expect(
      screen.getByText(
        'That covers a lot. Which area do you want to start with?',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Money owed' }));
    expect(onAsk).toHaveBeenCalledWith('Money owed');
    expect(
      screen.queryByText('Was this answer right?'),
    ).not.toBeInTheDocument();
  });
});

describe('AnswerCoverage', () => {
  const summary = (key: string, o: Partial<SourceSummary>): SourceSummary => ({
    type: dataTypeByKey(key)!,
    totalRows: 50,
    windowRows: 50,
    dataThrough: null,
    throughText: null,
    stale: false,
    weakest: null,
    status: 'up-to-date',
    latestFile: null,
    ...o,
  });

  it('lists only the types answers use, with rows and how far each runs', () => {
    render(
      <AnswerCoverage
        sources={[
          summary('deliveries', {
            status: 'gap',
            throughText: 'Through Sun 13 Sept',
            weakest: {
              field: 'deliveredAt',
              label: 'delivered date',
              applicable: 100,
              missing: 18,
              share: 0.82,
            },
          }),
          summary('orders', {
            totalRows: 1,
            status: 'up-to-date',
            throughText: 'Through Today',
          }),
          summary('complaints', { totalRows: 0, status: 'no-file' }),
          summary('payments', {}),
        ]}
      />,
    );
    expect(
      screen.getByText(
        '50 rows · Through Sun 13 Sept · 18% missing a delivered date',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('1 row · Through Today')).toBeInTheDocument();
    expect(screen.getByText('No records yet')).toBeInTheDocument();
    expect(
      screen.getByText('Customers, Suppliers, Payments'),
    ).toBeInTheDocument();
    expect(screen.getByText('Not used for answers yet')).toBeInTheDocument();
    expect(screen.queryByText(/out of date/)).not.toBeInTheDocument();
  });

  it('marks out-of-date sources and says what that means for answers', () => {
    render(
      <AnswerCoverage
        sources={[
          summary('deliveries', {
            status: 'out-of-date',
            stale: true,
            throughText: 'Through Sun 13 Sept · 96 days old',
          }),
          summary('orders', {
            status: 'not-importable',
            stale: true,
            throughText: 'Through Sun 6 Sept · 103 days old',
          }),
        ]}
      />,
    );
    expect(
      screen.getByText('50 rows · Through Sun 13 Sept · 96 days old'),
    ).toHaveClass('text-(--color-high)');
    expect(screen.getByText(/2 sources are out of date/)).toHaveTextContent(
      'where the data ends',
    );
    expect(
      screen.getByRole('link', { name: 'Upload newer files' }),
    ).toHaveAttribute('href', '/data');
  });
});

describe('IssueAskPanel', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function renderPanel() {
    render(
      <IssueAskPanel
        issueId="issue-1"
        organizationName="Oja Home"
        evidenceFacts={3}
        questions={[
          'Why is this happening?',
          'Is this getting better or worse?',
        ]}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Ask about this issue' }),
    );
  }

  it('opens beside the issue with suggested questions', () => {
    renderPanel();
    expect(
      screen.getByRole('dialog', { name: 'Ask about this issue' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Suggested for this issue' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks about this issue and keeps the answer when reopened', async () => {
    global.fetch = respond({
      ok: true,
      data: { interactionId: 'int-1', answer: answered },
    });
    renderPanel();
    fireEvent.click(
      screen.getByRole('button', { name: 'Why is this happening?' }),
    );

    expect(
      await screen.findByText('Late deliveries rose on last week.'),
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/assistant',
      expect.objectContaining({
        body: JSON.stringify({
          question: 'Why is this happening?',
          issueId: 'issue-1',
        }),
      }),
    );
    expect(
      screen.getByText(
        'Using this issue · 3 evidence values · Oja Home’s data',
      ),
    ).toBeInTheDocument();
    // The next step is on this issue already, so there's no link back to it.
    expect(
      screen.queryByRole('link', { name: /Open the issue/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Decide on the reorder suggestion.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Ask about this issue' }),
    );
    expect(
      screen.getByText('Late deliveries rose on last week.'),
    ).toBeInTheDocument();
  });
});
