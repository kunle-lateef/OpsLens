import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import { DayStrip, type DayStripDay } from './DayStrip';
import { EventChain } from './EventChain';
import { EventRow, type EventRowData } from './EventRow';

const mix = (critical: number, high: number, other: number) => ({
  critical,
  high,
  other,
  total: critical + high + other,
});

describe('DayStrip', () => {
  const days: DayStripDay[] = [
    { key: '2026-09-12', label: 'Sat 12', mix: mix(0, 0, 0), isToday: false },
    { key: '2026-09-13', label: 'Sun 13', mix: mix(1, 2, 3), isToday: true },
  ];

  it('links a day with events to its list and describes the mix', () => {
    render(<DayStrip days={days} />);
    const link = screen.getByRole('link', {
      name: 'Sun 13: 6 events, 1 critical, 2 high',
    });
    expect(link).toHaveAttribute('href', '#day-2026-09-13');
  });

  it('does not link an empty day', () => {
    render(<DayStrip days={days} />);
    expect(
      screen.getByRole('group', { name: 'Sat 12: 0 events' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

const row = (overrides: Partial<EventRowData> = {}): EventRowData => ({
  id: 'e1',
  time: '09:40',
  severity: 'High',
  sentence: 'Order #ORD-1050 was delivered late',
  source: 'deliveries.csv',
  ...overrides,
});

describe('EventRow', () => {
  it('shows the time, sentence and source file', () => {
    render(
      <ul>
        <EventRow event={row()} />
      </ul>,
    );
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('09:40');
    expect(item).toHaveTextContent('Order #ORD-1050 was delivered late');
    expect(item).toHaveTextContent('deliveries.csv');
  });

  it('says so when the source or severity was not recorded', () => {
    render(
      <ul>
        <EventRow event={row({ source: null, severity: null })} />
      </ul>,
    );
    expect(screen.getByText('Source not recorded')).toBeInTheDocument();
    expect(screen.getByText('No severity recorded')).toBeInTheDocument();
  });
});

describe('EventChain', () => {
  it('names the shared record and lists the events in order', () => {
    render(
      <ul>
        <EventChain
          subject="order #48213"
          events={[
            row({ id: 'a', sentence: 'Order #48213 was delayed' }),
            row({ id: 'b', sentence: 'Brightmart made a complaint' }),
          ]}
        />
      </ul>,
    );
    expect(
      screen.getByRole('heading', { name: '2 events on order #48213' }),
    ).toBeInTheDocument();
    const steps = within(screen.getAllByRole('list')[1])
      .getAllByRole('listitem')
      .filter((li) => li.getAttribute('aria-hidden') !== 'true');
    expect(steps.map((li) => li.textContent)).toEqual([
      expect.stringContaining('delayed'),
      expect.stringContaining('complaint'),
    ]);
    expect(
      screen.getByText('Grouped because both are about order #48213.'),
    ).toBeInTheDocument();
  });
});
