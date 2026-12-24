import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import type { StoredMemo } from '@/lib/reports';

import { LegacyReport } from './LegacyReport';
import { ReportMemo, type CitedIssue } from './ReportMemo';
import { ReportRail } from './ReportRail';

const memo: StoredMemo = {
  version: 2,
  headline: 'Late deliveries rose',
  summary: 'Delays climbed for a second week.',
  wentWrong: [{ text: 'Delays rose.', issueId: 'a' }],
  worthWatching: [{ text: 'Complaints may climb.', issueId: 'b' }],
  wentWell: [{ text: 'Orders held steady.', issueId: null }],
  estimates: [{ text: 'Delays may keep rising.', issueId: 'a' }],
  recommendations: [
    {
      title: 'Ask for a date',
      reason: 'Most delays trace to them.',
      issueId: 'a',
    },
    {
      title: 'Review stock levels',
      reason: 'Two items ran low.',
      issueId: 'gone',
    },
  ],
};

const issues = new Map<string, CitedIssue>([
  [
    'a',
    {
      id: 'a',
      title: 'Late deliveries',
      status: 'InProgress',
      confidence: 'High',
    },
  ],
  [
    'b',
    {
      id: 'b',
      title: 'Complaints rising',
      status: 'Detected',
      confidence: 'Low',
    },
  ],
]);

function renderMemo(m: StoredMemo = memo) {
  render(
    <ReportMemo
      memo={m}
      issues={issues}
      kicker="16–22 Nov · Written Mon 23 Nov, 06:00"
      period="16–22 Nov"
    />,
  );
}

describe('ReportMemo', () => {
  it('shows the headline and the drafted-by line', () => {
    renderMemo();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Late deliveries rose',
    );
    expect(
      screen.getByText(/Drafted by OpsLens from your imports for 16–22 Nov/),
    ).toBeInTheDocument();
  });

  it('links lines to their issues and shows the issue’s own confidence', () => {
    renderMemo();
    const watching = screen
      .getByRole('heading', { name: 'Worth watching' })
      .closest('section')!;
    expect(within(watching).getByText('Low confidence')).toBeInTheDocument();
    expect(
      within(watching).getByRole('link', {
        name: 'Open issue: Complaints rising',
      }),
    ).toHaveAttribute('href', '/issues/b');

    const well = screen
      .getByRole('heading', { name: 'What went well' })
      .closest('section')!;
    expect(within(well).queryByRole('link')).toBeNull();

    const estimates = screen
      .getByRole('heading', { name: 'Estimates for next week' })
      .closest('section')!;
    expect(within(estimates).getByText('High confidence')).toBeInTheDocument();
  });

  it('sends decisions to the issue, and says when an issue is no longer there', () => {
    renderMemo();
    const recs = screen
      .getByRole('heading', { name: 'Recommendations for next week' })
      .closest('section')!;
    const items = within(recs).getAllByRole('listitem');
    expect(within(items[0]).getByText('In progress')).toBeInTheDocument();
    expect(
      within(items[0]).getByRole('link', {
        name: 'Decide in the issue: Late deliveries',
      }),
    ).toHaveAttribute('href', '/issues/a');
    expect(within(items[1]).queryByRole('link')).toBeNull();
    expect(
      within(items[1]).getByText('Not tied to an issue'),
    ).toBeInTheDocument();
  });

  it('leaves out empty sections', () => {
    renderMemo({
      ...memo,
      worthWatching: [],
      estimates: [],
      recommendations: [],
    });
    expect(
      screen.queryByRole('heading', { name: 'Worth watching' }),
    ).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Estimates for next week' }),
    ).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Recommendations for next week' }),
    ).toBeNull();
  });
});

describe('ReportRail', () => {
  it('marks the newest as latest and the open one as current', () => {
    render(
      <ReportRail
        currentId="r2"
        reports={[
          { id: 'r1', period: '23–29 Nov' },
          { id: 'r2', period: '16–22 Nov' },
        ]}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveTextContent('Latest');
    expect(links[1]).not.toHaveTextContent('Latest');
    expect(links[1]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).toHaveAttribute('href', '/reports/r2');
  });
});

describe('ReportRail with a skipped week', () => {
  it('lists it as text, and keeps Latest on the newest real report', () => {
    render(
      <ReportRail
        currentId="r1"
        reports={[
          { id: null, period: '23–29 Nov' },
          { id: 'r1', period: '16–22 Nov' },
        ]}
      />,
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link')).toHaveTextContent('Latest');
    expect(screen.getByText('No new records')).toBeInTheDocument();
  });
});

describe('LegacyReport', () => {
  it('shows non-empty sections and labels the estimates', () => {
    render(
      <LegacyReport
        kicker="1–7 Sept"
        content={{
          biggestWins: ['Orders held steady'],
          biggestRisks: [],
          anomalies: [],
          predictedRisks: ['Delays may rise'],
          recommendedPriorities: [],
        }}
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'What went well' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'What went wrong' }),
    ).toBeNull();
    const risks = screen
      .getByRole('heading', { name: 'Risks ahead' })
      .closest('section')!;
    expect(
      within(risks).getByText('Drafted by OpsLens · not certain'),
    ).toBeInTheDocument();
  });
});
