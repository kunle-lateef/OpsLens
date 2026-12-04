import type { Department } from '@/lib/issues-feed';
import type { HealthComponentKey } from '@/lib/health-score';

// Pure logic for the department views (Figma "Departments — Logistics",
// 71:2166): the period in the URL, each department's metrics worked out
// from already-imported rows, and the plain sentences around them. No
// database access, so all of it is unit-tested. Every figure is counted
// straight from rows — nothing here is a model call or a guess.

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEPARTMENT_SLUG: Record<Department, string> = {
  Logistics: 'logistics',
  Inventory: 'inventory',
  Finance: 'finance',
  Customer: 'customer',
};

/** Which part of the Operational Health Score each department card shows. */
export const DEPARTMENT_HEALTH: Record<
  Department,
  { key: HealthComponentKey; label: string }
> = {
  Logistics: { key: 'delivery', label: 'Delivery health' },
  Inventory: { key: 'inventory', label: 'Inventory health' },
  Finance: { key: 'financial', label: 'Financial health' },
  Customer: { key: 'customer', label: 'Customer health' },
};

export const DEPARTMENT_PERIODS = [7, 30, 90] as const;
export type DepartmentPeriod = (typeof DEPARTMENT_PERIODS)[number];

/** Unknown or missing values fall back to 30 days, never an error. */
export function parseDepartmentPeriod(
  value: string | string[] | undefined,
): DepartmentPeriod {
  const raw = Number(Array.isArray(value) ? value[0] : value);
  return DEPARTMENT_PERIODS.find((p) => p === raw) ?? 30;
}

export function departmentHref(
  department: Department,
  period: DepartmentPeriod,
): string {
  const base = `/departments/${DEPARTMENT_SLUG[department]}`;
  return period === 30 ? base : `${base}?period=${period}`;
}

export type Window = { start: Date; end: Date };

/** This period and the one just before it, the same length. */
export function periodWindows(
  now: Date,
  days: number,
): { current: Window; previous: Window } {
  const start = new Date(now.getTime() - days * DAY_MS);
  return {
    current: { start, end: now },
    previous: { start: new Date(start.getTime() - days * DAY_MS), end: start },
  };
}

function within(date: Date | null, window: Window): date is Date {
  return date !== null && date >= window.start && date < window.end;
}

// How many points a trend line gets: one a day for a week, otherwise
// evenly sized slices so 90 days doesn't become 90 jittery points.
function bucketCount(window: Window): number {
  const days = Math.round(
    (window.end.getTime() - window.start.getTime()) / DAY_MS,
  );
  return Math.min(days, 15);
}

/** Counts of dates in each equal slice of the window, oldest first. */
export function trendCounts(dates: (Date | null)[], window: Window): number[] {
  const buckets = bucketCount(window);
  const span = window.end.getTime() - window.start.getTime();
  const counts = new Array<number>(buckets).fill(0);
  for (const date of dates) {
    if (!within(date, window)) continue;
    const index = Math.min(
      buckets - 1,
      Math.floor(((date.getTime() - window.start.getTime()) / span) * buckets),
    );
    counts[index]++;
  }
  return counts;
}

export type MetricFormat = 'count' | 'percent' | 'days' | 'money';

export type DepartmentMetric = {
  key: string;
  label: string;
  /** Null when there's nothing to count it from in this period. */
  value: number | null;
  /** Null when there was nothing to count in the previous period. */
  previous: number | null;
  /** A figure known only as it stands today, with no earlier value. */
  asOfNow?: boolean;
  format: MetricFormat;
  /** Which way is better; null when neither is (e.g. a volume). */
  better: 'up' | 'down' | null;
  /** Points for the trend line, or null when there isn't one. */
  trend: number[] | null;
  /** Why it can't be shown, said when value is null in both periods. */
  needs?: string;
};

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / DAY_MS;
}

// ── Logistics ────────────────────────────────────────────────────────────

export type DeliveryRow = {
  id: string;
  createdAt: Date;
  dispatchedAt: Date | null;
  expectedAt: Date | null;
  deliveredAt: Date | null;
  failureReason: string | null;
};

export function logisticsMetrics(
  deliveries: DeliveryRow[],
  /** Timestamps of DELIVERY_DELAYED events. */
  delays: Date[],
  windows: { current: Window; previous: Window },
): DepartmentMetric[] {
  const inWindow = (w: Window) =>
    deliveries.filter((d) => within(d.createdAt, w));
  const onTime = (w: Window) => {
    const known = inWindow(w).filter(
      (d) => d.deliveredAt !== null && d.expectedAt !== null,
    );
    if (known.length === 0) return null;
    const early = known.filter((d) => d.deliveredAt! <= d.expectedAt!);
    return (early.length / known.length) * 100;
  };
  const timeToDeliver = (w: Window) =>
    mean(
      inWindow(w)
        .filter((d) => d.deliveredAt !== null && d.dispatchedAt !== null)
        .map((d) => daysBetween(d.dispatchedAt!, d.deliveredAt!)),
    );
  const failed = (w: Window) =>
    inWindow(w).filter((d) => d.failureReason !== null);
  const late = (w: Window) => delays.filter((date) => within(date, w));

  const { current, previous } = windows;
  return [
    {
      key: 'deliveries',
      label: 'Deliveries',
      value: inWindow(current).length,
      previous: inWindow(previous).length,
      format: 'count',
      better: null,
      trend: trendCounts(
        deliveries.map((d) => d.createdAt),
        current,
      ),
    },
    {
      key: 'late',
      label: 'Late deliveries',
      value: late(current).length,
      previous: late(previous).length,
      format: 'count',
      better: 'down',
      trend: trendCounts(delays, current),
    },
    {
      key: 'on-time',
      label: 'On-time delivery',
      value: onTime(current),
      previous: onTime(previous),
      format: 'percent',
      better: 'up',
      trend: null,
      needs: 'an expected date on each delivery',
    },
    {
      key: 'failed',
      label: 'Failed deliveries',
      value: failed(current).length,
      previous: failed(previous).length,
      format: 'count',
      better: 'down',
      trend: trendCounts(
        failed(current).map((d) => d.createdAt),
        current,
      ),
    },
    {
      key: 'time-to-deliver',
      label: 'Avg. time to deliver',
      value: timeToDeliver(current),
      previous: timeToDeliver(previous),
      format: 'days',
      better: 'down',
      trend: null,
      needs: 'dispatch and delivered dates',
    },
  ];
}

// ── Finance ──────────────────────────────────────────────────────────────

export type InvoiceRow = {
  id: string;
  amount: number;
  status: string;
  issuedAt: Date | null;
  paidAt: Date | null;
};

export function financeMetrics(
  invoices: InvoiceRow[],
  windows: { current: Window; previous: Window },
): DepartmentMetric[] {
  const issued = (w: Window) => invoices.filter((i) => within(i.issuedAt, w));
  const paid = (w: Window) => invoices.filter((i) => within(i.paidAt, w));
  const daysToPay = (w: Window) =>
    mean(
      paid(w)
        .filter((i) => i.issuedAt !== null)
        .map((i) => daysBetween(i.issuedAt!, i.paidAt!)),
    );
  const overdue = invoices.filter((i) => i.status === 'overdue');

  const { current, previous } = windows;
  return [
    {
      key: 'overdue',
      label: 'Overdue now',
      value: sum(overdue.map((i) => i.amount)),
      previous: null,
      asOfNow: true,
      format: 'money',
      better: 'down',
      trend: null,
    },
    {
      key: 'collected',
      label: 'Collected',
      value: sum(paid(current).map((i) => i.amount)),
      previous: sum(paid(previous).map((i) => i.amount)),
      format: 'money',
      better: 'up',
      trend: trendCounts(
        invoices.map((i) => i.paidAt),
        current,
      ),
    },
    {
      key: 'invoiced',
      label: 'Invoiced',
      value: sum(issued(current).map((i) => i.amount)),
      previous: sum(issued(previous).map((i) => i.amount)),
      format: 'money',
      better: null,
      trend: trendCounts(
        invoices.map((i) => i.issuedAt),
        current,
      ),
    },
    {
      key: 'days-to-pay',
      label: 'Avg. days to pay',
      value: daysToPay(current),
      previous: daysToPay(previous),
      format: 'days',
      better: 'down',
      trend: null,
      needs: 'issue and paid dates on invoices',
    },
    {
      key: 'outstanding',
      label: 'Unpaid invoices',
      value: invoices.filter((i) => i.paidAt === null && i.status !== 'paid')
        .length,
      previous: null,
      asOfNow: true,
      format: 'count',
      better: 'down',
      trend: null,
    },
  ];
}

// ── Inventory ────────────────────────────────────────────────────────────

export type InventoryRow = {
  id: string;
  quantity: number;
  reorderThreshold: number | null;
};

export function isLowStock(item: InventoryRow): boolean {
  return (
    item.reorderThreshold !== null && item.quantity <= item.reorderThreshold
  );
}

export function inventoryMetrics(
  items: InventoryRow[],
  /** Timestamps of INVENTORY_LOW events. */
  lowEvents: Date[],
  windows: { current: Window; previous: Window },
): DepartmentMetric[] {
  const events = (w: Window) => lowEvents.filter((date) => within(date, w));
  const { current, previous } = windows;
  return [
    {
      key: 'low-now',
      label: 'At or below reorder level',
      value: items.filter(isLowStock).length,
      previous: null,
      asOfNow: true,
      format: 'count',
      better: 'down',
      trend: null,
    },
    {
      key: 'low-events',
      label: 'Low-stock alerts',
      value: events(current).length,
      previous: events(previous).length,
      format: 'count',
      better: 'down',
      trend: trendCounts(lowEvents, current),
    },
    {
      key: 'items',
      label: 'Stock lines tracked',
      value: items.length,
      previous: null,
      asOfNow: true,
      format: 'count',
      better: null,
      trend: null,
    },
  ];
}

// ── Customer ─────────────────────────────────────────────────────────────

export type ComplaintRow = {
  id: string;
  createdAt: Date;
  resolvedAt: Date | null;
};

export function customerMetrics(
  complaints: ComplaintRow[],
  /** createdAt of each order. */
  orders: Date[],
  windows: { current: Window; previous: Window },
): DepartmentMetric[] {
  const raised = (w: Window) =>
    complaints.filter((c) => within(c.createdAt, w));
  const orderCount = (w: Window) => orders.filter((o) => within(o, w)).length;
  const rate = (w: Window) => {
    const total = orderCount(w);
    return total === 0 ? null : (raised(w).length / total) * 100;
  };
  const timeToResolve = (w: Window) =>
    mean(
      complaints
        .filter((c) => within(c.resolvedAt, w))
        .map((c) => daysBetween(c.createdAt, c.resolvedAt!)),
    );

  const { current, previous } = windows;
  return [
    {
      key: 'complaints',
      label: 'Complaints',
      value: raised(current).length,
      previous: raised(previous).length,
      format: 'count',
      better: 'down',
      trend: trendCounts(
        complaints.map((c) => c.createdAt),
        current,
      ),
    },
    {
      key: 'complaint-rate',
      label: 'Orders with a complaint',
      value: rate(current),
      previous: rate(previous),
      format: 'percent',
      better: 'down',
      trend: null,
      needs: 'orders in the same period',
    },
    {
      key: 'open',
      label: 'Open complaints',
      value: complaints.filter((c) => c.resolvedAt === null).length,
      previous: null,
      asOfNow: true,
      format: 'count',
      better: 'down',
      trend: null,
    },
    {
      key: 'time-to-resolve',
      label: 'Avg. time to resolve',
      value: timeToResolve(current),
      previous: timeToResolve(previous),
      format: 'days',
      better: 'down',
      trend: null,
      needs: 'a resolved date on complaints',
    },
    {
      key: 'orders',
      label: 'Orders',
      value: orderCount(current),
      previous: orderCount(previous),
      format: 'count',
      better: null,
      trend: trendCounts(orders, current),
    },
  ];
}

// ── Wording ──────────────────────────────────────────────────────────────

const count = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "2,184", "81%", "2.8 days", or the money formatter's "$42.8k". */
export function formatMetricValue(
  metric: Pick<DepartmentMetric, 'value' | 'format'>,
  money: (amount: number) => string,
): string {
  const { value, format } = metric;
  if (value === null) return 'No data';
  switch (format) {
    case 'count':
      return count.format(value);
    case 'percent':
      return `${Math.round(value)}%`;
    case 'days':
      return `${oneDecimal.format(value)} days`;
    case 'money':
      return money(value);
  }
}

export type MetricChange = {
  text: string;
  /** Null when there's no better or worse, or nothing moved. */
  tone: 'better' | 'worse' | null;
  /** The relative size of the move, for picking the biggest one. */
  size: number;
};

const MINUS = '−';

function signed(value: string, delta: number): string {
  return `${delta > 0 ? '+' : MINUS}${value}`;
}

/**
 * The change column: "+4%", "−7 pts", "+0.6 days". Null when there's no
 * earlier figure to compare with, so nothing is ever compared with zero
 * that wasn't really zero.
 */
export function metricChange(
  metric: DepartmentMetric,
  money: (amount: number) => string,
): MetricChange | null {
  const { value, previous, format, better } = metric;
  if (value === null || previous === null) return null;
  const delta = value - previous;
  const tone =
    better === null || Math.abs(delta) < 1e-9
      ? null
      : delta > 0 === (better === 'up')
        ? 'better'
        : 'worse';

  let text: string;
  let size: number;
  if (format === 'percent') {
    const points = Math.round(delta);
    text =
      points === 0 ? 'No change' : signed(`${Math.abs(points)} pts`, points);
    size = Math.abs(delta) / 100;
  } else if (format === 'days') {
    const rounded = Math.round(delta * 10) / 10;
    text =
      rounded === 0
        ? 'No change'
        : signed(`${oneDecimal.format(Math.abs(rounded))} days`, rounded);
    size = previous === 0 ? Math.abs(delta) : Math.abs(delta / previous);
  } else if (previous === 0) {
    // A rise from nothing has no meaningful percentage.
    text =
      value === 0
        ? 'No change'
        : format === 'money'
          ? signed(money(Math.abs(delta)), delta)
          : signed(count.format(Math.abs(delta)), delta);
    size = value === 0 ? 0 : 1;
  } else {
    const percent = Math.round((delta / previous) * 100);
    text =
      percent === 0 ? 'No change' : signed(`${Math.abs(percent)}%`, percent);
    size = Math.abs(delta / previous);
  }
  return { text, tone: text === 'No change' ? null : tone, size };
}

/**
 * "What changed": the metric that moved most in the wrong direction, said
 * plainly. Falls back to the biggest move of any kind, and to null when
 * nothing can be compared with the previous period.
 */
export function describeWhatChanged(
  metrics: DepartmentMetric[],
  days: number,
  money: (amount: number) => string,
): string | null {
  const moves = metrics
    .map((metric) => ({ metric, change: metricChange(metric, money) }))
    .filter(
      (m): m is { metric: DepartmentMetric; change: MetricChange } =>
        m.change !== null && m.change.text !== 'No change',
    );
  if (moves.length === 0) return null;
  const worse = moves.filter((m) => m.change.tone === 'worse');
  const pool = worse.length > 0 ? worse : moves;
  const { metric } = pool.reduce((a, b) =>
    b.change.size > a.change.size ? b : a,
  );
  const rose = metric.value! > metric.previous!;
  const from = formatMetricValue({ ...metric, value: metric.previous }, money);
  const to = formatMetricValue(metric, money);
  return `${metric.label} ${rose ? 'rose' : 'fell'} from ${from} to ${to}, compared with the previous ${days} days.`;
}
