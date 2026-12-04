import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { PriorityFacts } from './PriorityFacts';

describe('PriorityFacts', () => {
  it('shows the label, never the raw score, and says it is not AI', () => {
    render(
      <PriorityFacts
        score={22}
        algorithmVersion={1}
        rank={{ position: 2, total: 7 }}
        rows={[{ label: 'Severity', value: 'High' }]}
      />,
    );
    expect(
      screen.getByText('High', { selector: 'p > span' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/22/)).not.toBeInTheDocument();
    expect(screen.getByText('#2 of 7 open issues')).toBeInTheDocument();
    expect(screen.getByText(/not by AI · method v1/)).toBeInTheDocument();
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
