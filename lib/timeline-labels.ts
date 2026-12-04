import { db } from '@/lib/db';
import type { OperationalEvent } from '@prisma/client';

// Resolves each event's real entityId into a short, human-readable label
// (a customer name, an order reference, a supplier name...) — see the
// developer-approved Timeline audit fix: a repeated event *type*
// ("complaint created") told nothing about whether it was the same
// customer three times or three different ones, which is the one thing
// worth knowing. Batches one query per distinct entityType actually
// present in the given events, not one query per event, and runs those
// queries side by side: each is a round trip to the database, so running
// them one after another made the Timeline take seconds longer.
//
// Not every OperationalEvent.type resolves to a label — an entityType not
// listed below (or a row that's since been deleted) simply renders with no
// label, never a guess. OperationalEvent.type is an open, extensible
// vocabulary (see db-migration-runner/SKILL.md); add an entry here for a
// new type only once it actually needs a label.
type Lookup = (ids: string[]) => Promise<[string, string][]>;

const LOOKUPS: Record<string, Lookup> = {
  Complaint: async (ids) => {
    const rows = await db.complaint.findMany({
      where: { id: { in: ids } },
      select: { id: true, customer: { select: { name: true } } },
    });
    return rows.map((row) => [row.id, row.customer.name]);
  },
  Delivery: async (ids) => {
    const rows = await db.delivery.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        orderId: true,
        order: { select: { externalId: true } },
      },
    });
    return rows.map((row) => [
      row.id,
      `Order #${row.order.externalId ?? row.orderId.slice(0, 8)}`,
    ]);
  },
  Invoice: async (ids) => {
    const rows = await db.invoice.findMany({
      where: { id: { in: ids } },
      select: { id: true, customer: { select: { name: true } } },
    });
    return rows.map((row) => [row.id, row.customer.name]);
  },
  Supplier: async (ids) => {
    const rows = await db.supplier.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return rows.map((row) => [row.id, row.name]);
  },
  InventoryItem: async (ids) => {
    const rows = await db.inventoryItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, product: { select: { name: true } } },
    });
    return rows.map((row) => [row.id, row.product.name]);
  },
  Warehouse: async (ids) => {
    const rows = await db.warehouse.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return rows.map((row) => [row.id, row.name]);
  },
  Order: async (ids) => {
    const rows = await db.order.findMany({
      where: { id: { in: ids } },
      select: { id: true, externalId: true },
    });
    return rows.map((row) => [
      row.id,
      `Order #${row.externalId ?? row.id.slice(0, 8)}`,
    ]);
  },
};

export async function resolveEventLabels(
  events: Pick<OperationalEvent, 'id' | 'entityType' | 'entityId'>[],
): Promise<Map<string, string>> {
  const idsByType = new Map<string, Set<string>>();
  for (const event of events) {
    const set = idsByType.get(event.entityType) ?? new Set<string>();
    set.add(event.entityId);
    idsByType.set(event.entityType, set);
  }

  // entityType -> (entityId -> label)
  const labelsByType = new Map(
    await Promise.all(
      [...idsByType]
        .filter(([type]) => Object.hasOwn(LOOKUPS, type))
        .map(
          async ([type, ids]) =>
            [type, new Map(await LOOKUPS[type]([...ids]))] as const,
        ),
    ),
  );

  const eventLabels = new Map<string, string>();
  for (const event of events) {
    const label = labelsByType.get(event.entityType)?.get(event.entityId);
    if (label) eventLabels.set(event.id, label);
  }
  return eventLabels;
}
