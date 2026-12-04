import { db } from '@/lib/db';
import {
  DATA_TYPES,
  WINDOW_DAYS,
  sourceStatus,
  weakestField,
  type DataTypeConfig,
  type DataTypeKey,
  type FieldCount,
  type FieldGap,
  type KeyField,
  type SourceStatus,
} from '@/lib/data-sources';

// Queries behind Data Sources and the fix-a-gap page. Every query is scoped
// to the organization. Definitions (which fields, which rows apply) live in
// lib/data-sources.ts.

type Where = Record<string, unknown>;
type Counter = (args: { where: Where }) => Promise<number>;

const COUNTERS: Record<DataTypeKey, Counter> = {
  orders: (args) => db.order.count(args),
  deliveries: (args) => db.delivery.count(args),
  invoices: (args) => db.invoice.count(args),
  complaints: (args) => db.complaint.count(args),
  customers: (args) => db.customer.count(args),
  suppliers: (args) => db.supplier.count(args),
  inventory: (args) => db.inventoryItem.count(args),
  payments: (args) => db.payment.count(args),
};

function windowWhere(
  organizationId: string,
  type: DataTypeConfig,
  now: Date,
): Where {
  if (type.snapshot) return { organizationId };
  const since = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  return { organizationId, createdAt: { gte: since } };
}

function appliesWhere(keyField: KeyField): Where {
  return keyField.appliesWhenStatus
    ? { status: { equals: keyField.appliesWhenStatus, mode: 'insensitive' } }
    : {};
}

function missingWhere(keyField: KeyField): Where {
  return keyField.text
    ? { OR: [{ [keyField.field]: null }, { [keyField.field]: '' }] }
    : { [keyField.field]: null };
}

/** Rows in the window that the field applies to but leave it empty. */
export function gapWhere(
  organizationId: string,
  type: DataTypeConfig,
  keyField: KeyField,
  now: Date,
): Where {
  return {
    ...windowWhere(organizationId, type, now),
    ...appliesWhere(keyField),
    ...missingWhere(keyField),
  };
}

async function fieldCounts(
  organizationId: string,
  type: DataTypeConfig,
  now: Date,
): Promise<FieldCount[]> {
  const count = COUNTERS[type.key];
  const base = windowWhere(organizationId, type, now);
  return Promise.all(
    type.keyFields.map(async (keyField) => {
      const [applicable, missing] = await Promise.all([
        count({ where: { ...base, ...appliesWhere(keyField) } }),
        count({ where: gapWhere(organizationId, type, keyField, now) }),
      ]);
      return { field: keyField.field, applicable, missing };
    }),
  );
}

export type LatestFile = { id: string; fileName: string; importedAt: Date };

/** The newest finished import whose confirmed mapping fed each entity. */
async function latestFilesByEntity(
  organizationId: string,
): Promise<Map<string, LatestFile>> {
  const imports = await db.dataImport.findMany({
    where: {
      organizationId,
      status: { in: ['Completed', 'PartiallyCompleted'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
    select: {
      id: true,
      fileName: true,
      completedAt: true,
      createdAt: true,
      mappings: {
        where: { confirmedByUser: true, targetEntity: { not: null } },
        select: { targetEntity: true },
      },
    },
  });
  const latest = new Map<string, LatestFile>();
  for (const dataImport of imports) {
    for (const { targetEntity } of dataImport.mappings) {
      if (targetEntity && !latest.has(targetEntity)) {
        latest.set(targetEntity, {
          id: dataImport.id,
          fileName: dataImport.fileName,
          importedAt: dataImport.completedAt ?? dataImport.createdAt,
        });
      }
    }
  }
  return latest;
}

export type SourceSummary = {
  type: DataTypeConfig;
  totalRows: number;
  windowRows: number;
  weakest: FieldGap | null;
  status: SourceStatus;
  latestFile: LatestFile | null;
};

export async function getSourceSummaries(
  organizationId: string,
  now: Date,
): Promise<SourceSummary[]> {
  const [latest, ...perType] = await Promise.all([
    latestFilesByEntity(organizationId),
    ...DATA_TYPES.map(async (type) => {
      const count = COUNTERS[type.key];
      const [totalRows, windowRows, counts] = await Promise.all([
        count({ where: { organizationId } }),
        count({ where: windowWhere(organizationId, type, now) }),
        fieldCounts(organizationId, type, now),
      ]);
      return { type, totalRows, windowRows, counts };
    }),
  ]);
  return perType.map(({ type, totalRows, windowRows, counts }) => {
    const weakest = weakestField(type, counts);
    return {
      type,
      totalRows,
      windowRows,
      weakest,
      status: sourceStatus(type, totalRows, weakest),
      latestFile: (type.entity && latest.get(type.entity)) || null,
    };
  });
}

export type RecentImport = {
  id: string;
  fileName: string;
  status: string;
  createdAt: Date;
  recordsImported: number | null;
};

export function getRecentImports(organizationId: string, take = 10) {
  return db.dataImport.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true,
      fileName: true,
      status: true,
      createdAt: true,
      recordsImported: true,
    },
  });
}

// --- The rows behind one gap -------------------------------------------

export type GapTable = {
  headers: string[];
  rows: (string | number | null)[][];
};

const day = (date: Date | null) =>
  date ? date.toISOString().slice(0, 10) : null;
const money = (value: { toString(): string } | null) =>
  value === null ? null : value.toString();

/**
 * Up to `take` rows missing the field, newest first, as display columns
 * that identify each row in the user's own terms (order ID, carrier…).
 */
export async function getGapRows(
  organizationId: string,
  type: DataTypeConfig,
  keyField: KeyField,
  now: Date,
  take: number,
): Promise<GapTable> {
  const where = gapWhere(organizationId, type, keyField, now) as never;
  switch (type.key) {
    case 'orders': {
      const rows = await db.order.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          externalId: true,
          status: true,
          orderedAt: true,
          expectedDeliveryAt: true,
          totalAmount: true,
          currency: true,
        },
      });
      return {
        headers: [
          'Order',
          'Status',
          'Ordered',
          'Expected',
          'Total',
          'Currency',
        ],
        rows: rows.map((r) => [
          r.externalId,
          r.status,
          day(r.orderedAt),
          day(r.expectedDeliveryAt),
          money(r.totalAmount),
          r.currency,
        ]),
      };
    }
    case 'deliveries': {
      const rows = await db.delivery.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          order: { select: { externalId: true } },
          carrier: true,
          status: true,
          dispatchedAt: true,
          expectedAt: true,
          deliveredAt: true,
        },
      });
      return {
        headers: [
          'Order',
          'Carrier',
          'Status',
          'Dispatched',
          'Expected',
          'Delivered',
        ],
        rows: rows.map((r) => [
          r.order.externalId,
          r.carrier,
          r.status,
          day(r.dispatchedAt),
          day(r.expectedAt),
          day(r.deliveredAt),
        ]),
      };
    }
    case 'invoices': {
      const rows = await db.invoice.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          externalId: true,
          customer: { select: { name: true } },
          status: true,
          amount: true,
          dueAt: true,
          paidAt: true,
        },
      });
      return {
        headers: ['Invoice', 'Customer', 'Status', 'Amount', 'Due', 'Paid'],
        rows: rows.map((r) => [
          r.externalId,
          r.customer.name,
          r.status,
          money(r.amount),
          day(r.dueAt),
          day(r.paidAt),
        ]),
      };
    }
    case 'complaints': {
      const rows = await db.complaint.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          order: { select: { externalId: true } },
          customer: { select: { name: true } },
          category: true,
          status: true,
          createdAt: true,
        },
      });
      return {
        headers: ['Order', 'Customer', 'Category', 'Status', 'Logged'],
        rows: rows.map((r) => [
          r.order?.externalId ?? null,
          r.customer.name,
          r.category,
          r.status,
          day(r.createdAt),
        ]),
      };
    }
    case 'customers': {
      const rows = await db.customer.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: { externalId: true, name: true, email: true, location: true },
      });
      return {
        headers: ['Customer ID', 'Name', 'Email', 'Location'],
        rows: rows.map((r) => [r.externalId, r.name, r.email, r.location]),
      };
    }
    case 'inventory': {
      const rows = await db.inventoryItem.findMany({
        where,
        take,
        orderBy: { updatedAt: 'desc' },
        select: {
          product: { select: { name: true, sku: true } },
          warehouse: { select: { name: true } },
          quantity: true,
          reorderThreshold: true,
        },
      });
      return {
        headers: ['Product', 'SKU', 'Warehouse', 'Quantity', 'Reorder level'],
        rows: rows.map((r) => [
          r.product.name,
          r.product.sku,
          r.warehouse.name,
          r.quantity,
          r.reorderThreshold,
        ]),
      };
    }
    case 'payments': {
      const rows = await db.payment.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          invoice: { select: { externalId: true } },
          amount: true,
          method: true,
          status: true,
          paidAt: true,
        },
      });
      return {
        headers: ['Invoice', 'Amount', 'Method', 'Status', 'Paid'],
        rows: rows.map((r) => [
          r.invoice.externalId,
          money(r.amount),
          r.method,
          r.status,
          day(r.paidAt),
        ]),
      };
    }
    case 'suppliers':
      return { headers: [], rows: [] };
  }
}

export async function getGapCounts(
  organizationId: string,
  type: DataTypeConfig,
  keyField: KeyField,
  now: Date,
) {
  const count = COUNTERS[type.key];
  const base = windowWhere(organizationId, type, now);
  const [applicable, missing, latest] = await Promise.all([
    count({ where: { ...base, ...appliesWhere(keyField) } }),
    count({ where: gapWhere(organizationId, type, keyField, now) }),
    type.entity
      ? latestFilesByEntity(organizationId).then(
          (files) => files.get(type.entity!) ?? null,
        )
      : Promise.resolve(null),
  ]);
  return { applicable, missing, latestFile: latest };
}
