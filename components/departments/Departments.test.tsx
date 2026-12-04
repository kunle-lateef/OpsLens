import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import type { DepartmentMetric } from '@/lib/departments';

import { DepartmentCards } from './DepartmentCards';
import { DepartmentSummary } from './DepartmentSummary';
import { MetricList } from './MetricList';

const money = (n: number) => `$${n}`;

describe('DepartmentCards', () => {
  it('links each department and marks the current one', () => {
    render(
      <DepartmentCards
        current="Finance"
        hrefFor={(d) => `/departments/${d.toLowerCase()}`}
        cards={[
          {
            department: 'Logistics',
            score: 68,
            healthLabel: 'Delivery health',
            openIssues: 3,
          },
          {
            department: 'Finance',
            score: null,
            healthLabel: 'Financial health',
            openIssues: 0,
          },
        ]}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveTextContent('68');
    expect(links[0]).toHaveTextContent('3 open');
    expect(links[1]).toHaveAttribute('aria-current', 'page');
    expect(links[1]).toHaveTextContent('Financial health · not enough data');
  });
});

const metric = (over: Partial<DepartmentMetric>): DepartmentMetric => ({
  key: 'late',
  label: 'Late deliveries',
  value: 12,
  previous: 8,
  format: 'count',
  better: 'down',
  trend: null,
  ...over,
});

describe('MetricList', () => {
  it('shows each figure with its change, and says which way is worse', () => {
    render(
      <MetricList
        metrics={[metric({})]}
        days={30}
        money={money}
        caveat={null}
      />,
    );
    const row = screen.getByRole('listitem');
    expect(row).toHaveTextContent('Late deliveries');
    expect(row).toHaveTextContent('12');
    expect(
      within(row).getByText('(worse)', { exact: false }),
    ).toBeInTheDocument();
  });

  it('marks a today-only figure and lists ones with nothing to count', () => {
    render(
      <MetricList
        metrics={[
          metric({
            key: 'now',
            label: 'Open complaints',
            previous: null,
            asOfNow: true,
          }),
          metric({
            key: 'none',
            label: 'On-time delivery',
            value: null,
            previous: null,
            needs: 'an expected date on each delivery',
          }),
        ]}
        days={30}
        money={money}
        caveat="3 of 10 deliveries have no delivered date yet."
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('as of now')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Not shown: on-time delivery (needs an expected date on each delivery).',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Left out')).toBeInTheDocument();
  });
});

describe('DepartmentSummary', () => {
  it('shows a likely cause only with its confidence and source issue', () => {
    render(
      <DepartmentSummary
        whatChanged="Late deliveries rose from 8 to 12."
        likelyWhy={{
          issueId: 'i1',
          issueTitle: 'Late deliveries up',
          narrative: 'Supplier A slowed down.',
          confidence: 'Medium',
        }}
      />,
    );
    expect(screen.getByText('Medium confidence')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Late deliveries up' }),
    ).toHaveAttribute('href', '/issues/i1');
  });

  it('renders nothing when there is nothing to say', () => {
    const { container } = render(
      <DepartmentSummary whatChanged={null} likelyWhy={null} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
