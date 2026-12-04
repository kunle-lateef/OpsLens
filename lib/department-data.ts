import type { ConfidenceLevel, IssueStatus } from '@prisma/client';

import { formatMoney } from '@/lib/brief-format';
import { db } from '@/lib/db';
import {
  DEPARTMENT_HEALTH,
  customerMetrics,
  financeMetrics,
  inventoryMetrics,
  isLowStock,
  logisticsMetrics,
  periodWindows,
  type DepartmentMetric,
  type DepartmentPeriod,
} from '@/lib/departments';
import { calculateHealthScore, getHealthScoreInputs } from '@/lib/health-score';
import {
  DEPARTMENTS,
  FEED_ISSUE_SELECT,
  departmentForInsightType,
  sortIssues,
  toFeedIssue,
  typesForDepartment,
  type Department,
  type FeedIssue,
} from '@/lib/issues-feed';
import { resolveEventLabels } from '@/lib/timeline-labels';
import { eventSentence } from '@/lib/timeline';

// Database reads for the department views. Every query is scoped to the
// signed-in organization; the arithmetic lives in lib/departments.ts.

const OPEN = { notIn: ['Resolved', 'Dismissed'] as IssueStatus[] };

export type DepartmentCard = {
  department: Department;
  /** The matching part of the Operational Health Score, or null. */
  score: number | null;
  healthLabel: string;
  openIssues: number;
};

/** The four cards across the top: health part and open issue count. */
export async function getDepartmentCards(
  organizationId: string,
): Promise<DepartmentCard[]> {
  const [inputs, openIssues] = await Promise.all([
    getHealthScoreInputs(organizationId),
    db.issue.findMany({
      where: { organizationId, status: OPEN },
      select: { insight: { select: { type: true } } },
    }),
  ]);
  const { components } = calculateHealthScore(inputs);
  return DEPARTMENTS.map((department) => {
    const health = DEPARTMENT_HEALTH[department];
    return {
      department,
      score: components[health.key].score,
      healthLabel: health.label,
      openIssues: openIssues.filter(
        (i) => departmentForInsightType(i.insight.type) === department,
      ).length,
    };
  });
}

export type SideRow = {
  key: string;
  label: string;
  detail?: string;
  value: string;
  /** Draws the value in the warning colour. */
  flagged?: boolean;
};

export type SidePanel = {
  title: string;
  caption: string;
  rows: SideRow[];
  empty: string;
};

export type RecentEvent = {
  id: string;
  timestamp: Date;
  severity: string | null;
  sentence: string;
};

export type LikelyWhy = {
  issueId: string;
  issueTitle: string;
  narrative: string;
  confidence: ConfidenceLevel;
};

export type DepartmentView = {
  metrics: DepartmentMetric[];
  /** A plain note about rows left out of the figures, or null. */
  caveat: string | null;
  issues: FeedIssue[];
  likelyWhy: LikelyWhy | null;
  side: SidePanel;
  recent: RecentEvent[];
  /** Formats an amount in the organization's invoice currency. */
  money: (amount: number) => string;
  /** The latest day anything was recorded, when the period is empty. */
  latestRecord: Date | null;
};

const percent = (part: number, whole: number) =>
  `${Math.round((part / whole) * 100)}%`;

export async function getDepartmentView(
  organizationId: string,
  department: Department,
  period: DepartmentPeriod,
  now: Date,
): Promise<DepartmentView> {
  const windows = periodWindows(now, period);
  const since = windows.previous.start;
  const types = typesForDepartment(department);

  const [issueRows, events, invoiceCurrencies] = await Promise.all([
    db.issue.findMany({
      where: {
        organizationId,
        status: OPEN,
        insight: { type: { in: types } },
      },
      select: {
        ...FEED_ISSUE_SELECT,
        insight: {
          select: { type: true, confidence: true, rootCauseNarrative: true },
        },
      },
    }),
    db.operationalEvent.findMany({
      where: { organizationId, type: { in: types } },
      orderBy: { timestamp: 'desc' },
      take: 5,
      select: {
        id: true,
        type: true,
        entityType: true,
        entityId: true,
        timestamp: true,
        severity: true,
      },
    }),
    db.invoice.findMany({
      where: { organizationId, currency: { not: null } },
      distinct: ['currency'],
      select: { currency: true },
    }),
  ]);

  // One currency means amounts can carry its symbol; more than one means
  // they're added as recorded, and the caveat says so.
  const currencies = invoiceCurrencies.map((c) => c.currency!);
  const currency = currencies.length === 1 ? currencies[0] : null;
  const money = (amount: number) => formatMoney(amount, currency);

  const issues = sortIssues(issueRows.map(toFeedIssue), 'priority');
  // "Likely why" is the recorded root cause of the highest-priority open
  // issue that has one — the narrative is only stored once its confidence
  // clears the bar, and it's shown with that confidence.
  const byId = new Map(issueRows.map((row) => [row.id, row]));
  const causeRow = issues
    .map((issue) => byId.get(issue.id)!)
    .find((row) => row.insight.rootCauseNarrative);
  const likelyWhy: LikelyWhy | null = causeRow
    ? {
        issueId: causeRow.id,
        issueTitle: causeRow.title,
        narrative: causeRow.insight.rootCauseNarrative!,
        confidence: causeRow.insight.confidence,
      }
    : null;

  const labels = await resolveEventLabels(events);
  const recent = events.map((event) => ({
    id: event.id,
    timestamp: event.timestamp,
    severity: event.severity,
    sentence: eventSentence({ ...event, label: labels.get(event.id) ?? null }),
  }));

  const detail = await departmentDetail(
    organizationId,
    department,
    since,
    windows,
    money,
  );
  const caveat =
    currencies.length > 1 && department === 'Finance'
      ? `Invoices use more than one currency (${currencies.join(', ')}), so amounts are added as recorded, without converting.`
      : detail.caveat;

  return {
    ...detail,
    caveat,
    issues,
    likelyWhy,
    recent,
    money,
  };
}

type Detail = Pick<
  DepartmentView,
  'metrics' | 'caveat' | 'side' | 'latestRecord'
>;

async function departmentDetail(
  organizationId: string,
  department: Department,
  since: Date,
  windows: ReturnType<typeof periodWindows>,
  money: (amount: number) => string,
): Promise<Detail> {
  const { current } = windows;

  if (department === 'Logistics') {
    const [deliveries, delays, latest] = await Promise.all([
      db.delivery.findMany({
        where: { organizationId, createdAt: { gte: since } },
        select: {
          id: true,
          createdAt: true,
          dispatchedAt: true,
          expectedAt: true,
          deliveredAt: true,
          failureReason: true,
          supplier: { select: { id: true, name: true } },
        },
      }),
      db.operationalEvent.findMany({
        where: {
          organizationId,
          type: 'DELIVERY_DELAYED',
          timestamp: { gte: since },
        },
        select: { entityId: true, timestamp: true },
      }),
      db.delivery.findFirst({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);
    const inPeriod = deliveries.filter(
      (d) => d.createdAt >= current.start && d.createdAt < current.end,
    );
    const undated = inPeriod.filter(
      (d) => d.deliveredAt === null && d.failureReason === null,
    ).length;

    const delayed = new Set(delays.map((d) => d.entityId));
    const bySupplier = new Map<
      string,
      { name: string; total: number; late: number }
    >();
    for (const d of inPeriod) {
      if (!d.supplier) continue;
      const row = bySupplier.get(d.supplier.id) ?? {
        name: d.supplier.name,
        total: 0,
        late: 0,
      };
      row.total++;
      if (delayed.has(d.id)) row.late++;
      bySupplier.set(d.supplier.id, row);
    }

    return {
      metrics: logisticsMetrics(
        deliveries,
        delays.map((d) => d.timestamp),
        windows,
      ),
      caveat:
        undated > 0
          ? `${undated} of ${inPeriod.length} deliveries in this period (${percent(undated, inPeriod.length)}) have no delivered date yet, so they're left out of time to deliver.`
          : null,
      side: {
        title: 'Late deliveries by supplier',
        caption: 'Deliveries in this period that were flagged late',
        empty: 'No deliveries linked to a supplier in this period.',
        rows: [...bySupplier.entries()]
          .sort(([, a], [, b]) => b.late / b.total - a.late / a.total)
          .slice(0, 5)
          .map(([id, row]) => ({
            key: id,
            label: row.name,
            value: `${row.late} of ${row.total} late`,
            flagged: row.late > 0 && row.late / row.total >= 0.2,
          })),
      },
      latestRecord: latest?.createdAt ?? null,
    };
  }

  if (department === 'Finance') {
    const [invoices, overdue, latest] = await Promise.all([
      db.invoice.findMany({
        where: {
          organizationId,
          OR: [
            { issuedAt: { gte: since } },
            { paidAt: { gte: since } },
            { status: 'overdue' },
            { paidAt: null },
          ],
        },
        select: {
          id: true,
          amount: true,
          status: true,
          issuedAt: true,
          paidAt: true,
        },
      }),
      db.invoice.groupBy({
        by: ['customerId'],
        where: { organizationId, status: 'overdue' },
        _sum: { amount: true },
        _count: true,
        orderBy: { _sum: { amount: 'desc' } },
        take: 5,
      }),
      db.invoice.findFirst({
        where: { organizationId, issuedAt: { not: null } },
        orderBy: { issuedAt: 'desc' },
        select: { issuedAt: true },
      }),
    ]);
    const customers = await db.customer.findMany({
      where: { organizationId, id: { in: overdue.map((o) => o.customerId) } },
      select: { id: true, name: true },
    });
    const name = new Map(customers.map((c) => [c.id, c.name]));

    return {
      metrics: financeMetrics(
        invoices.map((i) => ({ ...i, amount: Number(i.amount) })),
        windows,
      ),
      caveat: null,
      side: {
        title: 'Customers with overdue invoices',
        caption: 'Largest overdue balances right now',
        empty: 'No overdue invoices right now.',
        rows: overdue.map((row) => ({
          key: row.customerId,
          label: name.get(row.customerId) ?? 'Unknown customer',
          detail: `${row._count} ${row._count === 1 ? 'invoice' : 'invoices'}`,
          value: money(Number(row._sum.amount ?? 0)),
          flagged: true,
        })),
      },
      latestRecord: latest?.issuedAt ?? null,
    };
  }

  if (department === 'Inventory') {
    const [items, lowEvents] = await Promise.all([
      db.inventoryItem.findMany({
        where: { organizationId },
        select: {
          id: true,
          quantity: true,
          reorderThreshold: true,
          updatedAt: true,
          product: { select: { name: true } },
          warehouse: { select: { name: true } },
        },
      }),
      db.operationalEvent.findMany({
        where: {
          organizationId,
          type: 'INVENTORY_LOW',
          timestamp: { gte: since },
        },
        select: { timestamp: true },
      }),
    ]);
    const noLevel = items.filter((i) => i.reorderThreshold === null).length;
    const low = items
      .filter(isLowStock)
      .sort(
        (a, b) =>
          a.quantity / Math.max(1, a.reorderThreshold!) -
          b.quantity / Math.max(1, b.reorderThreshold!),
      );

    return {
      metrics: inventoryMetrics(
        items,
        lowEvents.map((e) => e.timestamp),
        windows,
      ),
      caveat:
        noLevel > 0
          ? `${noLevel} of ${items.length} stock lines (${percent(noLevel, items.length)}) have no reorder level, so they can't show as low stock.`
          : null,
      side: {
        title: 'Lowest stock',
        caption: 'Stock lines at or below their reorder level, right now',
        empty: 'Nothing is at or below its reorder level.',
        rows: low.slice(0, 5).map((item) => ({
          key: item.id,
          label: item.product.name,
          detail: item.warehouse.name,
          value: `${item.quantity} / ${item.reorderThreshold}`,
          flagged: true,
        })),
      },
      latestRecord: items.reduce<Date | null>(
        (latest, i) => (!latest || i.updatedAt > latest ? i.updatedAt : latest),
        null,
      ),
    };
  }

  const [complaints, orders, categories, latest] = await Promise.all([
    db.complaint.findMany({
      where: {
        organizationId,
        OR: [{ createdAt: { gte: since } }, { resolvedAt: null }],
      },
      select: { id: true, createdAt: true, resolvedAt: true },
    }),
    db.order.findMany({
      where: { organizationId, createdAt: { gte: since } },
      select: { createdAt: true },
    }),
    db.complaint.groupBy({
      by: ['category'],
      where: {
        organizationId,
        createdAt: { gte: current.start, lt: current.end },
      },
      _count: true,
      orderBy: { _count: { category: 'desc' } },
      take: 5,
    }),
    db.complaint.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
  ]);

  return {
    metrics: customerMetrics(
      complaints,
      orders.map((o) => o.createdAt),
      windows,
    ),
    caveat: null,
    side: {
      title: 'Complaints by category',
      caption: 'Complaints raised in this period',
      empty: 'No complaints in this period.',
      rows: categories.map((row) => ({
        key: row.category ?? 'none',
        label: row.category ?? 'No category recorded',
        value: String(row._count),
      })),
    },
    latestRecord: latest?.createdAt ?? null,
  };
}
