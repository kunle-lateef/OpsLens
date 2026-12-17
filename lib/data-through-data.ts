import { db } from '@/lib/db';
import { capAtNow, type DataThroughByType } from '@/lib/data-through';

// The query behind lib/data-through.ts: the newest record date for each
// kind of record that has one. Customers and suppliers are reference lists
// with no record date, so they have no data-through date. Complaints only
// carry the date they were recorded, so theirs is that. Inventory is a
// stock count, so its date is when the count was last updated.

function newest(...dates: (Date | null)[]): Date | null {
  return dates.reduce<Date | null>(
    (latest, date) => (date && (!latest || date > latest) ? date : latest),
    null,
  );
}

export async function getDataThroughByType(
  organizationId: string,
  now: Date,
): Promise<DataThroughByType> {
  const where = { organizationId };
  const [orders, deliveries, invoices, complaints, payments, inventory] =
    await Promise.all([
      db.order.aggregate({ where, _max: { orderedAt: true } }),
      db.delivery.aggregate({
        where,
        _max: { deliveredAt: true, dispatchedAt: true, expectedAt: true },
      }),
      db.invoice.aggregate({ where, _max: { issuedAt: true } }),
      db.complaint.aggregate({ where, _max: { createdAt: true } }),
      db.payment.aggregate({ where, _max: { paidAt: true } }),
      db.inventoryItem.aggregate({ where, _max: { updatedAt: true } }),
    ]);

  return {
    orders: capAtNow(orders._max.orderedAt, now),
    deliveries: capAtNow(
      newest(
        deliveries._max.deliveredAt,
        deliveries._max.dispatchedAt,
        deliveries._max.expectedAt,
      ),
      now,
    ),
    invoices: capAtNow(invoices._max.issuedAt, now),
    complaints: capAtNow(complaints._max.createdAt, now),
    payments: capAtNow(payments._max.paidAt, now),
    inventory: capAtNow(inventory._max.updatedAt, now),
  };
}

/** When the latest import finished, for the "Last import" detail. */
export async function getLastImportAt(
  organizationId: string,
): Promise<Date | null> {
  const latest = await db.dataImport.findFirst({
    where: { organizationId, completedAt: { not: null } },
    orderBy: { completedAt: 'desc' },
    select: { completedAt: true },
  });
  return latest?.completedAt ?? null;
}
