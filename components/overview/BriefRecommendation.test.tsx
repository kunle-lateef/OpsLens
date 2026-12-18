import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/app/(dashboard)/issues/actions', () => ({
  loadEvidenceRecords: vi.fn(),
}));

import { BriefRecommendation } from './BriefRecommendation';

const recommendation = {
  title: "Review Supplier A's current order fulfillment performance",
  rationale: null,
  confidence: 'Medium' as const,
  issueId: 'issue-1',
  issueTitle: 'Delivery delays have increased',
  evidence: [
    {
      id: 'e1',
      sourceType: 'delivery',
      description: 'Delivery delay count over the last 30 days',
      metricValue: 14,
      comparisonValue: 6,
      period: null,
    },
  ],
};

describe('BriefRecommendation', () => {
  it('names the waiting count for phones and sends the decision to the issue', () => {
    render(
      <BriefRecommendation recommendation={recommendation} pendingCount={3} />,
    );
    expect(screen.getByText('Needs your decision · 3')).toHaveClass(
      'md:hidden',
    );
    expect(screen.getByText('Recommendation')).toHaveClass('max-md:hidden');
    expect(
      screen.getByRole('link', { name: /Decide on the issue/ }),
    ).toHaveAttribute('href', '/issues/issue-1');
    expect(
      screen.getByText('Accept, modify or reject there, with all the evidence'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Delivery delay count/)).toBeInTheDocument();
  });

  it('says there is nothing to decide when no suggestion is waiting', () => {
    render(<BriefRecommendation recommendation={null} pendingCount={0} />);
    expect(screen.getByText(/Nothing to decide yet/)).toBeInTheDocument();
    expect(screen.queryByText(/Needs your decision/)).not.toBeInTheDocument();
  });
});
