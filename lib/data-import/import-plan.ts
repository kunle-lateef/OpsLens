import { db } from '@/lib/db';
import { readBlobText } from '@/lib/storage';
import { parseCsvText } from '@/lib/data-import/csv';
import {
  collectLookupKeys,
  planNormalization,
  type ExistingLookups,
  type NormalizationPlan,
} from '@/lib/data-import/normalize';

/**
 * Builds the plan an import will write: the file's rows, the user's
 * confirmed mappings, and what the workspace already has. The review step
 * (UX audit item 6) and the import itself both call this, so the counts a
 * user approves are the import's own numbers, not an estimate. Reads only.
 */
export async function buildImportPlan(
  dataImport: { id: string; organizationId: string; fileUrl: string },
  now: Date,
  generateId: () => string,
): Promise<{ rowCount: number; plan: NormalizationPlan }> {
  const confirmedMappings = await db.dataMapping.findMany({
    where: {
      dataImportId: dataImport.id,
      confirmedByUser: true,
      targetEntity: { not: null },
      targetField: { not: null },
    },
  });
  const mappings = confirmedMappings.map((m) => ({
    entity: m.targetEntity as string,
    field: m.targetField as string,
    sourceField: m.sourceField,
  }));

  const content = await readBlobText(dataImport.fileUrl);
  const { rows } = parseCsvText(content);

  const organizationId = dataImport.organizationId;
  const keys = collectLookupKeys(rows, mappings);

  const [
    existingCustomers,
    existingWarehouses,
    existingSuppliers,
    existingOrders,
  ] = await Promise.all([
    keys.customerExternalIds.length > 0 || keys.customerEmails.length > 0
      ? db.customer.findMany({
          where: {
            organizationId,
            OR: [
              keys.customerExternalIds.length > 0
                ? { externalId: { in: keys.customerExternalIds } }
                : undefined,
              keys.customerEmails.length > 0
                ? { email: { in: keys.customerEmails } }
                : undefined,
            ].filter((clause): clause is NonNullable<typeof clause> =>
              Boolean(clause),
            ),
          },
          select: { id: true, externalId: true, email: true },
        })
      : Promise.resolve([]),
    keys.warehouseNames.length > 0
      ? db.warehouse.findMany({
          where: { organizationId, name: { in: keys.warehouseNames } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    keys.supplierNames.length > 0
      ? db.supplier.findMany({
          where: { organizationId, name: { in: keys.supplierNames } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    keys.orderExternalIds.length > 0
      ? db.order.findMany({
          where: {
            organizationId,
            externalId: { in: keys.orderExternalIds },
          },
          select: { id: true, externalId: true },
        })
      : Promise.resolve([]),
  ]);

  const existing: ExistingLookups = {
    customerIdByExternalId: new Map(
      existingCustomers
        .filter((c) => c.externalId)
        .map((c) => [c.externalId as string, c.id]),
    ),
    customerIdByEmail: new Map(
      existingCustomers
        .filter((c) => c.email)
        .map((c) => [c.email as string, c.id]),
    ),
    warehouseIdByName: new Map(existingWarehouses.map((w) => [w.name, w.id])),
    supplierIdByName: new Map(existingSuppliers.map((s) => [s.name, s.id])),
    orderIdByExternalId: new Map(
      existingOrders
        .filter((o) => o.externalId)
        .map((o) => [o.externalId as string, o.id]),
    ),
  };

  const plan = planNormalization(
    rows,
    mappings,
    organizationId,
    dataImport.id,
    existing,
    now,
    generateId,
  );
  return { rowCount: rows.length, plan };
}
