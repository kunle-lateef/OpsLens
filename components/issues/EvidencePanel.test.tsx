import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import { EvidencePanel, type EvidenceItem } from './EvidencePanel';

const evidence: EvidenceItem[] = [
  {
    id: 'e1',
    sourceType: 'metric',
    description: 'Late deliveries',
    metricValue: 14,
    comparisonValue: 6,
    period: 'Last 30 days',
  },
  {
    id: 'e2',
    sourceType: 'event',
    description: 'Supplier A missed a restock',
    metricValue: null,
    comparisonValue: null,
    period: null,
  },
];

describe('EvidencePanel table', () => {
  it('shows every row with its value, comparison and change', () => {
    render(<EvidencePanel variant="table" evidence={evidence} />);
    const table = screen.getByRole('table', { name: 'Evidence' });
    const rows = within(table).getAllByRole('row');
    // header + two evidence rows
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent('Late deliveries');
    expect(rows[1]).toHaveTextContent('+133%');
    expect(rows[1]).toHaveTextContent('was 6 · +133% · Last 30 days');
  });

  it('shows a dash rather than inventing a number', () => {
    render(<EvidencePanel variant="table" evidence={evidence} />);
    const row = screen.getAllByRole('row')[2];
    expect(within(row).getAllByText('—')).toHaveLength(3);
  });
});
