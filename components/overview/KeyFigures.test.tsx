import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { currentWindow, weekEndingOn } from '@/lib/brief-window';
import type { KeyFigures as KeyFiguresData } from '@/lib/morning-brief';

import { KeyFigures } from './KeyFigures';

const TZ = 'Africa/Lagos';
const NOW = new Date('2026-12-16T10:00:00Z');
const WINDOW = currentWindow(NOW, TZ);

const NO_OVERDUE: KeyFiguresData['overdueInvoices'] = {
  count: 0,
  amount: 0,
  currency: null,
  topCustomer: null,
};

function late(
  thisWeek: number,
  lastWeek: number,
): NonNullable<KeyFiguresData['lateDeliveries']> {
  return {
    thisWeek,
    lastWeek,
    deliveriesInWindow: 300,
    lastDeliveryAt: new Date('2026-12-16T08:00:00Z'),
    lastActiveWeek: null,
  };
}

function renderFigures(figures: Partial<KeyFiguresData>) {
  return render(
    <KeyFigures
      figures={{
        window: WINDOW,
        lateDeliveries: null,
        stock: null,
        overdueInvoices: NO_OVERDUE,
        ...figures,
      }}
      now={NOW}
      timeZone={TZ}
    />,
  );
}

describe('KeyFigures', () => {
  it('shows each counted figure with its comparison and links to its rows', () => {
    renderFigures({
      lateDeliveries: late(142, 109),
      stock: { atZero: 6, belowReorder: 2 },
      overdueInvoices: {
        count: 5,
        amount: 42_800_000,
        currency: 'NGN',
        topCustomer: { name: 'Bamidele Stores', count: 4 },
      },
    });

    expect(screen.getByText('109 last week · +30%')).toBeInTheDocument();
    expect(screen.getByText('SKUs at zero')).toBeInTheDocument();
    expect(screen.getByText('₦42.8m')).toBeInTheDocument();
    expect(screen.getByText('overdue now')).toBeInTheDocument();
    expect(
      screen.getByText('Bamidele Stores · 4 of 5 invoices'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /late deliveries/ }),
    ).toHaveAttribute('href', '/departments/logistics');
  });

  it('names the days it counts', () => {
    renderFigures({ lateDeliveries: late(3, 4) });

    expect(screen.getByText('Last 7 days, 10–16 Dec')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Show/ })).toBeNull();
  });

  it('says there is no data instead of showing a zero it never counted', () => {
    renderFigures({});

    expect(screen.getByText('No delivery data yet')).toBeInTheDocument();
    expect(screen.getByText('No inventory data yet')).toBeInTheDocument();
    expect(screen.getByText('Nothing overdue')).toBeInTheDocument();
  });

  it('offers the last week with deliveries when this week has none', () => {
    const lastDeliveryAt = new Date('2026-09-13T15:00:00Z');
    renderFigures({
      lateDeliveries: {
        thisWeek: 0,
        lastWeek: 0,
        deliveriesInWindow: 0,
        lastDeliveryAt,
        lastActiveWeek: weekEndingOn(lastDeliveryAt, TZ),
      },
    });

    // Not "0 late deliveries": there was nothing to count.
    expect(
      screen.getByRole('link', { name: /late deliveries/ }),
    ).toHaveTextContent(/^—late deliveries/);
    expect(
      screen.getByText('No deliveries since Sun 13 Sept'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: 'Show 7–13 Sept, the last week with deliveries →',
      }),
    ).toHaveAttribute('href', '/overview?week=2026-09-13');
  });

  it('labels an earlier week and links back to this one', () => {
    render(
      <KeyFigures
        figures={{
          window: weekEndingOn(new Date('2026-09-13T15:00:00Z'), TZ),
          lateDeliveries: late(14, 6),
          stock: null,
          overdueInvoices: NO_OVERDUE,
        }}
        now={NOW}
        timeZone={TZ}
      />,
    );

    expect(
      screen.getByText(
        'Deliveries from 7–13 Sept · stock and invoices as of today',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('6 the week before · +133%')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to this week' }),
    ).toHaveAttribute('href', '/overview');
  });

  it('uses the singular for one', () => {
    renderFigures({
      lateDeliveries: late(1, 0),
      stock: { atZero: 1, belowReorder: 0 },
      overdueInvoices: {
        count: 1,
        amount: 500,
        currency: null,
        topCustomer: null,
      },
    });

    expect(screen.getByText('late delivery')).toBeInTheDocument();
    expect(screen.getByText('SKU at zero')).toBeInTheDocument();
    expect(screen.getByText('1 invoice')).toBeInTheDocument();
  });
});
