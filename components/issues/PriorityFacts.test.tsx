import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { PriorityFacts } from './PriorityFacts';

describe('PriorityFacts', () => {
  it('shows the rank, never a High/Medium/Low word or the raw score', () => {
    render(
      <PriorityFacts
        score={22}
        algorithmVersion={1}
        rank={{ position: 2, total: 7 }}
        rows={[{ label: 'Severity', value: 'High' }]}
      />,
    );
    expect(screen.getByText('#2')).toBeInTheDocument();
    expect(screen.getByText('of 7 open issues')).toBeInTheDocument();
    expect(
      screen.queryByText(/^(Critical|High|Medium|Low)$/, {
        selector: 'p > span',
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/22/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Ranked by a fixed formula .* not by AI · method v1/),
    ).toBeInTheDocument();
  });

  it('says a closed issue is not ranked', () => {
    render(
      <PriorityFacts score={22} algorithmVersion={1} rank={null} rows={[]} />,
    );
    expect(screen.getByText('Not ranked')).toBeInTheDocument();
    expect(screen.getByText('closed')).toBeInTheDocument();
  });

  it('says plainly when no score was recorded', () => {
    render(
      <PriorityFacts
        score={null}
        algorithmVersion={null}
        rank={null}
        rows={[]}
      />,
    );
    expect(screen.getByText('Not scored')).toBeInTheDocument();
  });
});
