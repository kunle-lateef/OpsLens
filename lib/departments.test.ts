import { describe, expect, it } from 'vitest';

import {
  customerMetrics,
  departmentHref,
  describeWhatChanged,
  financeMetrics,
  formatMetricValue,
  inventoryMetrics,
  logisticsMetrics,
  metricChange,
  parseDepartmentPeriod,
  periodWindows,
  trendCounts,
  type DeliveryRow,
  type DepartmentMetric,
} from '@/lib/departments';

const now = new Date('2026-12-03T12:00:00Z');
const windows = periodWindows(now, 30);
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
const money = (n: number) => `$${n}`;
const byKey = (metrics: DepartmentMetric[], key: string) =>
  metrics.find((m) => m.key === key)!;

describe('period', () => {
  it('reads 7, 30 or 90 days and falls back to 30', () => {
    expect(parseDepartmentPeriod('7')).toBe(7);
    expect(parseDepartmentPeriod('90')).toBe(90);
    expect(parseDepartmentPeriod('45')).toBe(30);
    expect(parseDepartmentPeriod(undefined)).toBe(30);
  });

  it('leaves the default out of links', () => {
    expect(departmentHref('Finance', 30)).toBe('/departments/finance');
    expect(departmentHref('Logistics', 7)).toBe(
      '/departments/logistics?period=7',
    );
  });

  it('compares with the period just before, the same length', () => {
    expect(windows.current.start).toEqual(daysAgo(30));
    expect(windows.previous).toEqual({ start: daysAgo(60), end: daysAgo(30) });
  });
});

describe('trendCounts', () => {
  it('counts dates into equal slices, ignoring ones outside the window', () => {
    const week = periodWindows(now, 7).current;
    const counts = trendCounts(
      [daysAgo(6.5), daysAgo(6.4), daysAgo(0.5), daysAgo(20), null],
      week,
    );
    expect(counts).toHaveLength(7);
    expect(counts[0]).toBe(2);
    expect(counts[6]).toBe(1);
    expect(counts.reduce((a, b) => a + b)).toBe(3);
  });
});

const delivery = (
  createdDaysAgo: number,
  extra: Partial<DeliveryRow> = {},
): DeliveryRow => ({
  id: `d${createdDaysAgo}-${Math.random()}`,
  createdAt: daysAgo(createdDaysAgo),
  dispatchedAt: null,
  expectedAt: null,
  deliveredAt: null,
  failureReason: null,
  ...extra,
});

describe('logisticsMetrics', () => {
  it('counts this period against the last one', () => {
    const metrics = logisticsMetrics(
      [delivery(1), delivery(2, { failureReason: 'Lost' }), delivery(40)],
      [daysAgo(3), daysAgo(4), daysAgo(45)],
      windows,
    );
    expect(byKey(metrics, 'deliveries')).toMatchObject({
      value: 2,
      previous: 1,
    });
    expect(byKey(metrics, 'late')).toMatchObject({ value: 2, previous: 1 });
    expect(byKey(metrics, 'failed')).toMatchObject({ value: 1, previous: 0 });
  });

  it('leaves on-time delivery empty without expected dates', () => {
    const metrics = logisticsMetrics([delivery(1)], [], windows);
    expect(byKey(metrics, 'on-time')).toMatchObject({
      value: null,
      previous: null,
    });
  });

  it('works out on-time share and average time to deliver', () => {
    const metrics = logisticsMetrics(
      [
        delivery(5, {
          dispatchedAt: daysAgo(5),
          expectedAt: daysAgo(2),
          deliveredAt: daysAgo(3),
        }),
        delivery(5, {
          dispatchedAt: daysAgo(5),
          expectedAt: daysAgo(4),
          deliveredAt: daysAgo(1),
        }),
      ],
      [],
      windows,
    );
    expect(byKey(metrics, 'on-time').value).toBe(50);
    expect(byKey(metrics, 'time-to-deliver').value).toBeCloseTo(3);
  });
});

describe('other departments', () => {
  it('finance: overdue is as of now; collected compares periods', () => {
    const metrics = financeMetrics(
      [
        {
          id: 'a',
          amount: 100,
          status: 'overdue',
          issuedAt: daysAgo(50),
          paidAt: null,
        },
        {
          id: 'b',
          amount: 40,
          status: 'paid',
          issuedAt: daysAgo(20),
          paidAt: daysAgo(10),
        },
        {
          id: 'c',
          amount: 60,
          status: 'paid',
          issuedAt: daysAgo(50),
          paidAt: daysAgo(40),
        },
      ],
      windows,
    );
    expect(byKey(metrics, 'overdue')).toMatchObject({
      value: 100,
      previous: null,
      asOfNow: true,
    });
    expect(byKey(metrics, 'collected')).toMatchObject({
      value: 40,
      previous: 60,
    });
    expect(byKey(metrics, 'days-to-pay').value).toBeCloseTo(10);
  });

  it('inventory: counts items at or below their reorder level', () => {
    const metrics = inventoryMetrics(
      [
        { id: 'a', quantity: 3, reorderThreshold: 5 },
        { id: 'b', quantity: 9, reorderThreshold: 5 },
        { id: 'c', quantity: 0, reorderThreshold: null },
      ],
      [daysAgo(1)],
      windows,
    );
    expect(byKey(metrics, 'low-now').value).toBe(1);
    expect(byKey(metrics, 'low-events')).toMatchObject({
      value: 1,
      previous: 0,
    });
  });

  it('customer: complaint share needs orders in the period', () => {
    const metrics = customerMetrics(
      [{ id: 'a', createdAt: daysAgo(2), resolvedAt: null }],
      [daysAgo(2), daysAgo(3), daysAgo(4), daysAgo(5)],
      windows,
    );
    expect(byKey(metrics, 'complaint-rate')).toMatchObject({
      value: 25,
      previous: null,
    });
    expect(byKey(metrics, 'open').value).toBe(1);
  });
});

const metric = (over: Partial<DepartmentMetric>): DepartmentMetric => ({
  key: 'k',
  label: 'Late deliveries',
  value: 12,
  previous: 8,
  format: 'count',
  better: 'down',
  trend: null,
  ...over,
});

describe('wording', () => {
  it('formats each kind of figure', () => {
    expect(formatMetricValue(metric({ value: 2184 }), money)).toBe('2,184');
    expect(
      formatMetricValue(metric({ format: 'percent', value: 80.6 }), money),
    ).toBe('81%');
    expect(
      formatMetricValue(metric({ format: 'days', value: 2.84 }), money),
    ).toBe('2.8 days');
    expect(
      formatMetricValue(metric({ format: 'money', value: 5 }), money),
    ).toBe('$5');
    expect(formatMetricValue(metric({ value: null }), money)).toBe('No data');
  });

  it('says how much it moved and whether that is better or worse', () => {
    expect(metricChange(metric({}), money)).toMatchObject({
      text: '+50%',
      tone: 'worse',
    });
    expect(
      metricChange(
        metric({ format: 'percent', value: 81, previous: 88, better: 'up' }),
        money,
      ),
    ).toMatchObject({ text: '−7 pts', tone: 'worse' });
    expect(metricChange(metric({ better: null }), money)?.tone).toBeNull();
    expect(metricChange(metric({ previous: null }), money)).toBeNull();
    expect(metricChange(metric({ value: 8 }), money)).toMatchObject({
      text: 'No change',
      tone: null,
    });
  });

  it('never gives a percentage for a rise from zero', () => {
    expect(metricChange(metric({ previous: 0, value: 5 }), money)?.text).toBe(
      '+5',
    );
  });

  it('describes the biggest move for the worse first', () => {
    const sentence = describeWhatChanged(
      [
        metric({
          key: 'a',
          label: 'Deliveries',
          value: 300,
          previous: 100,
          better: null,
        }),
        metric({ key: 'b' }),
        metric({ key: 'c', label: 'Failed deliveries', value: 2, previous: 4 }),
      ],
      30,
      money,
    );
    expect(sentence).toBe(
      'Late deliveries rose from 8 to 12, compared with the previous 30 days.',
    );
  });

  it('says nothing when nothing can be compared', () => {
    expect(
      describeWhatChanged([metric({ previous: null })], 30, money),
    ).toBeNull();
  });
});
