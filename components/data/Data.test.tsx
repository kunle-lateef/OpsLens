import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { confirmMappings } from '@/app/(dashboard)/data/actions';
import type { ReviewMapping } from '@/lib/data-import/mapping-review';
import { dataTypeByKey } from '@/lib/data-sources';
import type { SourceSummary } from '@/lib/data-sources-data';

import { MappingReviewForm } from './MappingReviewForm';
import { SourceList, phoneFiguresText } from './SourceList';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@vercel/blob/client', () => ({ upload: vi.fn() }));
vi.mock('@/app/(dashboard)/data/actions', () => ({
  confirmMappings: vi.fn(),
  createDataImport: vi.fn(),
}));

const mockedConfirm = vi.mocked(confirmMappings);

function source(
  key: string,
  overrides: Partial<SourceSummary> = {},
): SourceSummary {
  return {
    type: dataTypeByKey(key)!,
    totalRows: 100,
    windowRows: 50,
    dataThrough: null,
    throughText: null,
    stale: false,
    weakest: null,
    status: 'up-to-date',
    latestFile: null,
    ...overrides,
  };
}

describe('SourceList', () => {
  const sources = [
    source('deliveries', {
      totalRows: 2184,
      status: 'gap',
      weakest: {
        field: 'deliveredAt',
        label: 'delivered date',
        applicable: 2000,
        missing: 612,
        share: 0.694,
      },
    }),
    source('complaints', { totalRows: 0, status: 'no-file' }),
    source('orders', {
      latestFile: {
        id: 'imp-1',
        fileName: 'orders.csv',
        importedAt: new Date(),
      },
      weakest: {
        field: 'orderedAt',
        label: 'order date',
        applicable: 50,
        missing: 0,
        share: 1,
      },
    }),
    source('payments', { status: 'not-importable' }),
  ];

  it('groups by status and links a gap to its fix page', () => {
    render(
      <SourceList
        sources={sources}
        fileTimes={new Map([['imp-1', 'Today 06:46']])}
        canImport
      />,
    );
    const attention = screen
      .getByRole('heading', { name: 'Needs attention · 2' })
      .closest('section')!;
    expect(
      within(attention).getByText('612 deliveries have no delivered date'),
    ).toBeInTheDocument();
    expect(within(attention).getByText('69% complete')).toBeInTheDocument();
    // Phones get the hidden columns back as one line (UX audit m2).
    expect(within(attention).getByText(/ · 69% complete$/)).toBeInTheDocument();
    expect(
      within(attention).getByRole('link', { name: 'Fix 612 rows' }),
    ).toHaveAttribute('href', '/data/gaps/deliveries/deliveredAt');
    expect(within(attention).getByText('No file yet')).toBeInTheDocument();

    expect(screen.getByText('orders.csv · Today 06:46')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Not from files yet · 1' }),
    ).toBeInTheDocument();
  });

  it('hides upload actions from viewers', () => {
    render(
      <SourceList sources={sources} fileTimes={new Map()} canImport={false} />,
    );
    expect(
      screen.queryByRole('button', { name: /Upload/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Fix 612 rows' }),
    ).toBeInTheDocument();
  });
});

describe('phoneFiguresText (UX audit m2)', () => {
  it('joins the row count and completeness', () => {
    expect(phoneFiguresText(51, '100% complete')).toBe(
      '51 rows · 100% complete',
    );
    expect(phoneFiguresText(1, null)).toBe('1 row');
    expect(phoneFiguresText(1318, '97% complete')).toBe(
      '1,318 rows · 97% complete',
    );
  });

  it('says when there are no rows', () => {
    expect(phoneFiguresText(0, null)).toBe('No rows yet');
  });
});

describe('MappingReviewForm', () => {
  const mappings: ReviewMapping[] = [
    {
      id: 'm-1',
      sourceField: 'order_id',
      targetEntity: 'Order',
      targetField: 'externalId',
      confidence: 0.95,
      sampleValues: ['ORD-1', 'ORD-2'],
      emptyCount: 0,
    },
    {
      id: 'm-2',
      sourceField: 'delivered_ts',
      targetEntity: 'Delivery',
      targetField: 'deliveredAt',
      confidence: 0.6,
      sampleValues: ['2026-11-02'],
      emptyCount: 612,
    },
    {
      id: 'm-3',
      sourceField: 'notes',
      targetEntity: null,
      targetField: null,
      confidence: null,
      sampleValues: [],
      emptyCount: 2000,
    },
  ];

  beforeEach(() => {
    mockedConfirm.mockReset();
    refresh.mockReset();
  });

  function renderForm() {
    render(
      <MappingReviewForm
        dataImportId="imp-1"
        mappings={mappings}
        rowCount={2000}
      />,
    );
  }

  it('shows samples, empties and the quality preview', () => {
    renderForm();
    expect(screen.getByText(/e\.g\. 2026-11-02/)).toBeInTheDocument();
    expect(screen.getByText('Every row is empty')).toBeInTheDocument();
    expect(screen.getByText(/2 columns imported/)).toBeInTheDocument();
    expect(screen.getByText('84% of their cells filled')).toBeInTheDocument();
    expect(screen.getByText(/will leave them out/).textContent).toContain(
      'figures that need a delivered date',
    );
  });

  it('blocks the import until a partial match is confirmed', async () => {
    mockedConfirm.mockResolvedValue({ ok: true, data: null });
    renderForm();
    const importButton = screen.getByRole('button', {
      name: 'Continue to review',
    });
    expect(importButton).toBeDisabled();
    expect(screen.getByText('1 suggestion to check')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(importButton).toBeEnabled();
    fireEvent.click(importButton);

    expect(mockedConfirm).toHaveBeenCalledWith({
      dataImportId: 'imp-1',
      mappings: [
        { mappingId: 'm-1', targetEntity: 'Order', targetField: 'externalId' },
        {
          mappingId: 'm-2',
          targetEntity: 'Delivery',
          targetField: 'deliveredAt',
        },
        { mappingId: 'm-3', targetEntity: null, targetField: null },
      ],
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('blocks two columns sent to the same field', () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    fireEvent.change(screen.getByLabelText('Where notes goes'), {
      target: { value: 'Delivery.deliveredAt' },
    });
    expect(
      screen.getByText(/delivered_ts and notes both go to Delivered date/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Continue to review' }),
    ).toBeDisabled();
  });
});
