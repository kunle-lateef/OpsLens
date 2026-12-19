import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { IssuesToolbar } from './IssuesToolbar';
import type { IssuesQuery, QuickFilter } from '@/lib/issues-feed';

const counts: Record<QuickFilter, number> = {
  'critical-high': 3,
  mine: 0,
  unassigned: 2,
  logistics: 4,
  inventory: 2,
  finance: 0,
  customer: 0,
};

const base: IssuesQuery = {
  view: 'open',
  filter: null,
  sort: 'priority',
  selected: null,
};

describe('IssuesToolbar quick filters (UX audit r4)', () => {
  it('marks the filter that is on and offers to clear it', () => {
    render(
      <IssuesToolbar
        query={{ ...base, filter: 'logistics' }}
        viewCounts={{ open: 7, closed: 3 }}
        filterCounts={counts}
      />,
    );
    const on = screen.getByRole('link', { name: /Logistics\s*, filter on/ });
    expect(on).toHaveAttribute('aria-current', 'true');
    expect(
      screen.getByRole('link', { name: /^Inventory/ }),
    ).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Clear filter' })).toHaveAttribute(
      'href',
      '/issues',
    );
  });

  it('has no Clear filter link when nothing is filtered', () => {
    render(
      <IssuesToolbar
        query={base}
        viewCounts={{ open: 7, closed: 3 }}
        filterCounts={counts}
      />,
    );
    expect(screen.getByText('Filter')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Clear filter' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /filter on/ }),
    ).not.toBeInTheDocument();
  });
});
