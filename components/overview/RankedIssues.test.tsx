import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { listEnd } from '@/lib/list-end';

import { RankedIssues } from './RankedIssues';

const issue = {
  id: 'issue-1',
  title: 'Stock-outs on 6 SKUs at Ikeja DC',
  description: '61 orders waiting on 6 SKUs',
  severity: 'Critical' as const,
  impactAmount: 9_600_000,
  impactCurrency: 'NGN',
};

describe('RankedIssues', () => {
  it('numbers issues by rank and links each to its detail page', () => {
    render(<RankedIssues issues={[issue]} openIssueCount={1} />);

    const row = screen.getByRole('link', { name: /Stock-outs on 6 SKUs/ });
    expect(row).toHaveAttribute('href', '/issues/issue-1');
    expect(row).toHaveTextContent('01');
    expect(row).toHaveTextContent('₦9.6m');
  });

  it('marks a missing impact estimate instead of printing zero', () => {
    render(
      <RankedIssues
        issues={[{ ...issue, impactAmount: null }]}
        openIssueCount={1}
      />,
    );
    expect(screen.getByText('No impact estimate')).toBeInTheDocument();
  });

  it('links to the rest when more are open than shown', () => {
    render(<RankedIssues issues={[issue]} openIssueCount={7} />);
    expect(
      screen.getByRole('link', { name: '6 more, lower priority →' }),
    ).toHaveAttribute('href', '/issues');
  });

  it('says so when nothing is open', () => {
    render(<RankedIssues issues={[]} openIssueCount={0} />);
    expect(screen.getByText('No open issues.')).toBeInTheDocument();
  });

  it('closes the list with the end line it is given (UX audit m3)', () => {
    render(
      <RankedIssues
        issues={[issue]}
        openIssueCount={1}
        end={listEnd({ shown: 1, open: 1, pending: 0, through: 'Sun 13 Sept' })}
      />,
    );
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('All caught up');
    expect(note).toHaveTextContent('Data through Sun 13 Sept');
  });
});
