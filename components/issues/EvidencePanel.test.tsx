import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const loadEvidenceRecords = vi.fn();
vi.mock('@/app/(dashboard)/issues/actions', () => ({
  loadEvidenceRecords: (input: unknown) => loadEvidenceRecords(input),
}));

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

describe('EvidencePanel records (item 5)', () => {
  const linked: EvidenceItem[] = [
    { ...evidence[0], recordCount: 13 },
    { ...evidence[1], recordCount: 1, supportsCause: true },
    {
      id: 'e3',
      sourceType: 'contributing_factor',
      description: 'Response time slowed',
      metricValue: null,
      comparisonValue: null,
      period: null,
      recordCount: 0,
      supportsCause: true,
    },
    {
      id: 'e4',
      sourceType: 'metric',
      description: 'An older row',
      metricValue: null,
      comparisonValue: null,
      period: null,
      recordCount: null,
    },
  ];

  it('labels each row and says what it cites, without dashes for observations', () => {
    render(<EvidencePanel variant="table" evidence={linked} />);
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Measured');
    expect(rows[2]).toHaveTextContent('Observation');
    expect(rows[2]).toHaveTextContent('No single number');
    expect(rows[2]).toHaveTextContent('Supports the likely cause');
    expect(within(rows[2]).queryAllByText('—')).toHaveLength(0);
    expect(rows[3]).toHaveTextContent('No records cited');
    expect(rows[4]).toHaveTextContent('Not linked to records');
  });

  it('opens the records panel with what the server counted', async () => {
    loadEvidenceRecords.mockResolvedValue({
      ok: true,
      data: {
        description: 'Late deliveries',
        kind: 'Measured',
        checked: true,
        total: 13,
        claimed: 14,
        range: '28 Aug – 13 Sept',
        facts: [
          {
            value: '13 of 29',
            label: 'Supplier A’s deliveries over these days',
          },
        ],
        records: [
          {
            key: 'r1',
            primary: 'ORD-1050',
            detail: 'FedEx · due 9 Sept · delivered 13 Sept',
            flag: '+4 d',
          },
        ],
        sources: ['From seed-demo-orders.csv, imported Sun 16 Aug'],
        timelineHref: '/timeline?period=30d&end=2026-09-13',
      },
    });
    render(<EvidencePanel variant="table" evidence={linked} />);
    fireEvent.click(screen.getAllByRole('button', { name: '13 records →' })[0]);
    expect(loadEvidenceRecords).toHaveBeenCalledWith({ evidenceId: 'e1' });
    expect(await screen.findByText('ORD-1050')).toBeInTheDocument();
    expect(screen.getByText('+4 d')).toBeInTheDocument();
    expect(screen.getByText('13 of 29')).toBeInTheDocument();
    expect(
      screen.getByText(/summary gives 14; this row cites 13 records/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'See these on Timeline →' }),
    ).toHaveAttribute('href', '/timeline?period=30d&end=2026-09-13');
  });
});
