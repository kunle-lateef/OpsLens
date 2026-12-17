import { db } from '@/lib/db';
import { formatMoney, formatWhen } from '@/lib/brief-format';
import {
  calendarDaysBetween,
  claimedMismatch,
  evidenceKind,
  formatDay,
  formatDayRange,
  type EvidenceKind,
} from '@/lib/evidence-records';

// The records panel's data (UX audit item 5): the events one evidence row
// cites, and the deliveries, invoices and other records behind them. Every
// query is scoped to the organization, including the evidence row itself,
// so an id from the browser can never reveal another organization's data.
// Everything shown is counted here from the database — the AI's own figure
// only appears as `claimed`, beside the real count, when they differ.

const ROW_LIMIT = 50;

export type RecordRow = {
  key: string;
  /** The user's own id where there is one: "ORD-1050". */
  primary: string;
  detail: string;
  /** "+4 d", "12 d overdue", "3 / 10"; null when nothing stands out. */
  flag: string | null;
};

export type EvidenceRecords = {
  description: string;
  kind: EvidenceKind;
  /** False for a row written before references were checked. */
  checked: boolean;
  total: number;
  /** The AI's whole-number figure when it differs from `total`. */
  claimed: number | null;
  /** "28 Aug – 13 Sept", across the cited events. */
  range: string | null;
  facts: { value: string; label: string }[];
  records: RecordRow[];
  sources: string[];
  timelineHref: string | null;
};

type Event = {
  id: string;
  type: string;
  entityType: string;
  entityId: string;
  timestamp: Date;
  value: number | null;
  sourceId: string | null;
  /** The CSV data row it came from (UX audit item 6); null before that. */
  sourceRow: number | null;
};

const pluralise = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

export async function getEvidenceRecords(
  organizationId: string,
  evidenceId: string,
  now: Date,
  timeZone: string,
): Promise<EvidenceRecords | null> {
  const evidence = await db.evidence.findFirst({
    where: { id: evidenceId, insight: { organizationId } },
    select: {
      description: true,
      metricValue: true,
      recordsChecked: true,
      records: {
        where: { operationalEvent: { organizationId } },
        select: {
          operationalEvent: {
            select: {
              id: true,
              type: true,
              entityType: true,
              entityId: true,
              timestamp: true,
              value: true,
              sourceId: true,
              sourceRow: true,
            },
          },
        },
      },
    },
  });
  if (!evidence) return null;

  const events: Event[] = evidence.records
    .map((r) => r.operationalEvent)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  const total = events.length;
  const base: EvidenceRecords = {
    description: evidence.description,
    kind: evidenceKind(evidence.metricValue),
    checked: evidence.recordsChecked,
    total,
    claimed: claimedMismatch(evidence.metricValue, total),
    range: null,
    facts: [],
    records: [],
    sources: [],
    timelineHref: null,
  };
  if (total === 0) return base;

  const newest = events[0].timestamp;
  const oldest = events[total - 1].timestamp;
  base.range = formatDayRange(oldest, newest, timeZone);
  base.timelineHref = `/timeline?period=30d&end=${dayKey(newest, timeZone)}`;

  const [rows, facts, sources] = await Promise.all([
    recordRows(organizationId, events.slice(0, ROW_LIMIT), timeZone, now),
    recordFacts(organizationId, events, oldest, newest),
    recordSources(organizationId, events, now, timeZone),
  ]);
  return { ...base, records: rows, facts, sources };
}

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function idsOf(events: Event[], entityType: string): string[] {
  return [
    ...new Set(
      events.filter((e) => e.entityType === entityType).map((e) => e.entityId),
    ),
  ];
}

/** One row per cited event, in the user's own terms, newest first. */
async function recordRows(
  organizationId: string,
  events: Event[],
  timeZone: string,
  now: Date,
): Promise<RecordRow[]> {
  const scoped = (entityType: string) => ({
    organizationId,
    id: { in: idsOf(events, entityType) },
  });
  const [
    deliveries,
    invoices,
    complaints,
    stock,
    suppliers,
    warehouses,
    orders,
  ] = await Promise.all([
    db.delivery.findMany({
      where: scoped('Delivery'),
      select: {
        id: true,
        carrier: true,
        deliveredAt: true,
        expectedAt: true,
        order: { select: { externalId: true, expectedDeliveryAt: true } },
        supplier: { select: { name: true } },
      },
    }),
    db.invoice.findMany({
      where: scoped('Invoice'),
      select: {
        id: true,
        externalId: true,
        amount: true,
        currency: true,
        dueAt: true,
        paidAt: true,
        customer: { select: { name: true } },
      },
    }),
    db.complaint.findMany({
      where: scoped('Complaint'),
      select: {
        id: true,
        category: true,
        createdAt: true,
        customer: { select: { name: true } },
        order: { select: { externalId: true } },
      },
    }),
    db.inventoryItem.findMany({
      where: scoped('InventoryItem'),
      select: {
        id: true,
        quantity: true,
        reorderThreshold: true,
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
      },
    }),
    db.supplier.findMany({
      where: scoped('Supplier'),
      select: { id: true, name: true, externalId: true },
    }),
    db.warehouse.findMany({
      where: scoped('Warehouse'),
      select: { id: true, name: true, externalId: true },
    }),
    db.order.findMany({
      where: scoped('Order'),
      select: { id: true, externalId: true, orderedAt: true },
    }),
  ]);

  const byId = <T extends { id: string }>(list: T[]) =>
    new Map(list.map((x) => [x.id, x]));
  const delivery = byId(deliveries);
  const invoice = byId(invoices);
  const complaint = byId(complaints);
  const item = byId(stock);
  const supplier = byId(suppliers);
  const warehouse = byId(warehouses);
  const order = byId(orders);
  const day = (d: Date | null) => (d ? formatDay(d, timeZone) : 'not recorded');

  const rows = events.map((event): RecordRow => {
    const key = event.id;
    const when = formatDay(event.timestamp, timeZone);
    switch (event.entityType) {
      case 'Delivery': {
        const d = delivery.get(event.entityId);
        if (!d) break;
        const due = d.expectedAt ?? d.order?.expectedDeliveryAt ?? null;
        const late =
          due && d.deliveredAt
            ? calendarDaysBetween(due, d.deliveredAt, timeZone)
            : null;
        return {
          key,
          primary: d.order?.externalId ?? 'Delivery',
          detail: [
            d.carrier,
            d.supplier?.name,
            `due ${day(due)}`,
            `delivered ${day(d.deliveredAt)}`,
          ]
            .filter(Boolean)
            .join(' · '),
          flag: late !== null && late > 0 ? `+${late} d` : null,
        };
      }
      case 'Invoice': {
        const inv = invoice.get(event.entityId);
        if (!inv) break;
        const overdue =
          inv.dueAt && !inv.paidAt
            ? calendarDaysBetween(inv.dueAt, now, timeZone)
            : null;
        return {
          key,
          primary: inv.externalId ?? 'Invoice',
          detail: [
            inv.customer?.name,
            formatMoney(Number(inv.amount), inv.currency),
            `due ${day(inv.dueAt)}`,
            inv.paidAt ? `paid ${day(inv.paidAt)}` : 'unpaid',
          ]
            .filter(Boolean)
            .join(' · '),
          flag: overdue ? `${overdue} d overdue` : null,
        };
      }
      case 'Complaint': {
        const c = complaint.get(event.entityId);
        if (!c) break;
        return {
          key,
          primary: c.order?.externalId ?? c.customer?.name ?? 'Complaint',
          detail: [
            c.order?.externalId ? c.customer?.name : null,
            c.category ?? 'No category recorded',
            day(c.createdAt),
          ]
            .filter(Boolean)
            .join(' · '),
          flag: null,
        };
      }
      case 'InventoryItem': {
        const i = item.get(event.entityId);
        if (!i) break;
        return {
          key,
          primary: i.product.sku ?? i.product.name,
          detail: `${i.product.name} · ${i.warehouse.name} · ${when}`,
          flag:
            i.reorderThreshold !== null
              ? `${i.quantity} / ${i.reorderThreshold}`
              : String(i.quantity),
        };
      }
      case 'Supplier': {
        const s = supplier.get(event.entityId);
        if (!s) break;
        return {
          key,
          primary: s.externalId ?? s.name,
          detail: `${s.externalId ? `${s.name} · ` : ''}${typeLabel(event.type)} · ${when}`,
          flag: null,
        };
      }
      case 'Warehouse': {
        const w = warehouse.get(event.entityId);
        if (!w) break;
        return {
          key,
          primary: w.externalId ?? w.name,
          detail: `${w.externalId ? `${w.name} · ` : ''}${typeLabel(event.type)} · ${when}`,
          flag: null,
        };
      }
      case 'Order': {
        const o = order.get(event.entityId);
        if (!o) break;
        return {
          key,
          primary: o.externalId ?? 'Order',
          detail: `${typeLabel(event.type)} · ${when}`,
          flag: null,
        };
      }
    }
    // The record behind the event is gone or of a kind not listed above:
    // still show the event itself rather than drop it from the count.
    return {
      key,
      primary: typeLabel(event.type),
      detail: `${event.entityType} · ${when}`,
      flag: null,
    };
  });
  // Where in its file each record came from, when the import recorded it.
  return rows.map((row, i) => {
    const sourceRow = events[i].sourceRow;
    return sourceRow
      ? {
          ...row,
          detail: `${row.detail} · row ${sourceRow.toLocaleString('en-GB')}`,
        }
      : row;
  });
}

/** "DELIVERY_DELAYED" → "Delivery delayed". */
function typeLabel(type: string): string {
  const words = type.toLowerCase().split('_').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Up to four figures counted from the records. For late deliveries, how
 * they split by supplier against each supplier's deliveries over the same
 * days — the check that settles a "supplier X is the cause" claim.
 */
async function recordFacts(
  organizationId: string,
  events: Event[],
  oldest: Date,
  newest: Date,
): Promise<{ value: string; label: string }[]> {
  const facts = [
    {
      value: events.length.toLocaleString('en-GB'),
      label: factNoun(events),
    },
  ];

  const deliveryIds = idsOf(events, 'Delivery');
  if (deliveryIds.length > 0) {
    const [cited, inRange] = await Promise.all([
      db.delivery.groupBy({
        by: ['supplierId'],
        where: { organizationId, id: { in: deliveryIds } },
        _count: true,
      }),
      db.delivery.groupBy({
        by: ['supplierId'],
        where: { organizationId, deliveredAt: { gte: oldest, lte: newest } },
        _count: true,
      }),
    ]);
    const supplierIds = [
      ...new Set(
        [...cited, ...inRange]
          .map((r) => r.supplierId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const names = new Map(
      (
        await db.supplier.findMany({
          where: { organizationId, id: { in: supplierIds } },
          select: { id: true, name: true },
        })
      ).map((s) => [s.id, s.name]),
    );
    const citedBy = new Map(cited.map((r) => [r.supplierId, r._count]));
    const rows = inRange
      .filter((r) => r.supplierId !== null)
      .map((r) => ({
        name: names.get(r.supplierId!) ?? 'Unknown supplier',
        cited: citedBy.get(r.supplierId) ?? 0,
        all: Math.max(r._count, citedBy.get(r.supplierId) ?? 0),
      }))
      .sort((a, b) => b.cited - a.cited || b.all - a.all)
      .slice(0, 3);
    for (const row of rows) {
      facts.push({
        value: `${row.cited} of ${row.all}`,
        label: `${row.name}’s deliveries over these days`,
      });
    }
    const noSupplier = citedBy.get(null) ?? 0;
    if (noSupplier > 0 && facts.length < 4) {
      facts.push({
        value: String(noSupplier),
        label: 'with no supplier recorded',
      });
    }
  }

  const invoiceIds = idsOf(events, 'Invoice');
  if (invoiceIds.length > 0 && facts.length < 4) {
    const sums = await db.invoice.groupBy({
      by: ['currency'],
      where: { organizationId, id: { in: invoiceIds }, paidAt: null },
      _sum: { amount: true },
      _count: true,
    });
    // Never add amounts in different currencies together.
    if (sums.length === 1) {
      facts.push({
        value: formatMoney(Number(sums[0]._sum.amount ?? 0), sums[0].currency),
        label: `unpaid across ${pluralise(sums[0]._count, 'invoice', 'invoices')}`,
      });
    }
  }

  return facts.slice(0, 4);
}

function factNoun(events: Event[]): string {
  const types = new Set(events.map((e) => e.type));
  if (types.size === 1) {
    const [type] = types;
    const label = typeLabel(type).toLowerCase();
    return events.length === 1 ? `${label} event` : `${label} events`;
  }
  return events.length === 1 ? 'record cited' : 'records cited';
}

/** Where the cited events came from: each file and when it was imported. */
async function recordSources(
  organizationId: string,
  events: Event[],
  now: Date,
  timeZone: string,
): Promise<string[]> {
  const ids = [
    ...new Set(events.map((e) => e.sourceId).filter((x): x is string => !!x)),
  ];
  const imports = await db.dataImport.findMany({
    where: { organizationId, id: { in: ids } },
    select: { id: true, fileName: true, completedAt: true, createdAt: true },
  });
  const found = new Set(imports.map((i) => i.id));
  const lines = imports.map(
    (i) =>
      `From ${i.fileName}, imported ${formatWhen(now, i.completedAt ?? i.createdAt, timeZone)}`,
  );
  const fromFile = events.filter(
    (e) => e.sourceId !== null && found.has(e.sourceId),
  ).length;
  if (fromFile === 0) {
    lines.push('Not imported from a file, so there’s no file to point to');
  } else if (fromFile < events.length) {
    lines.push(
      `${pluralise(events.length - fromFile, 'record wasn’t', 'records weren’t')} imported from a file`,
    );
  }
  return lines;
}
