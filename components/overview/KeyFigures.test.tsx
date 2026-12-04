import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { KeyFigures } from './KeyFigures';

describe('KeyFigures', () => {
  it('shows each counted figure with its comparison and links to its rows', () => {
    render(
      <KeyFigures
        figures={{
          lateDeliveries: { thisWeek: 142, lastWeek: 109 },
          stock: { atZero: 6, belowReorder: 2 },
          overdueInvoices: {
            count: 5,
            amount: 42_800_000,
            currency: 'NGN',
            topCustomer: { name: 'Bamidele Stores', count: 4 },
          },
        }}
      />,
    );

    expect(screen.getByText('109 last week · +30%')).toBeInTheDocument();
    expect(screen.getByText('SKUs at zero')).toBeInTheDocument();
    expect(screen.getByText('₦42.8m')).toBeInTheDocument();
    expect(
      screen.getByText('Bamidele Stores · 4 of 5 invoices'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /late deliveries/ }),
    ).toHaveAttribute('href', '/departments/logistics');
  });

  it('says there is no data instead of showing a zero it never counted', () => {
    render(
      <KeyFigures
        figures={{
          lateDeliveries: null,
          stock: null,
          overdueInvoices: {
            count: 0,
            amount: 0,
            currency: null,
            topCustomer: null,
          },
        }}
      />,
    );

    expect(screen.getByText('No delivery data yet')).toBeInTheDocument();
    expect(screen.getByText('No inventory data yet')).toBeInTheDocument();
    expect(screen.getByText('Nothing overdue')).toBeInTheDocument();
  });

  it('uses the singular for one', () => {
    render(
      <KeyFigures
        figures={{
          lateDeliveries: { thisWeek: 1, lastWeek: 0 },
          stock: { atZero: 1, belowReorder: 0 },
          overdueInvoices: {
            count: 1,
            amount: 500,
            currency: null,
            topCustomer: null,
          },
        }}
      />,
    );

    expect(screen.getByText('late delivery')).toBeInTheDocument();
    expect(screen.getByText('SKU at zero')).toBeInTheDocument();
    expect(screen.getByText('1 invoice')).toBeInTheDocument();
  });
});
