import type { NormalizationPlan } from '@/lib/data-import/normalize';
import { TARGET_FIELDS } from '@/lib/data-import/target-fields';

/**
 * What the review step (UX audit item 6) shows before anything is written:
 * the plan's own counts, so "Import 211 rows" imports exactly 211.
 */
export type ImportReview = {
  rows: number;
  willImport: number;
  willSkip: number;
  added: { label: string; value: string }[];
  /** Skipped rows grouped by reason, row numbers ascending. */
  skipped: { reason: string; rows: number[] }[];
  rowsOnExistingOrders: number;
  unreadable: { label: string; count: number; example: string }[];
};

const fmt = (n: number) => n.toLocaleString('en-GB');

function fieldLabel(key: string): string {
  const [entity, field] = key.split('.');
  return (
    TARGET_FIELDS.find((t) => t.entity === entity && t.field === field)
      ?.label ?? field
  );
}

export function summariseImportPlan(
  rows: number,
  plan: NormalizationPlan,
): ImportReview {
  const pairs: [string, number, number?][] = [
    ['New orders', plan.ordersToCreate.length],
    ['Orders already in OpsLens, updated', plan.ordersToUpdate.length],
    ['Deliveries', plan.deliveriesToCreate.length],
    ['Invoices', plan.invoicesToCreate.length],
    ['Complaints', plan.complaintsToCreate.length],
    ['New customers', plan.customersToCreate.length],
    ['New suppliers', plan.suppliersToCreate.length],
    ['New warehouses', plan.warehousesToCreate.length],
  ];
  const byReason = new Map<string, number[]>();
  for (const { row, reason } of plan.skippedRows) {
    const list = byReason.get(reason) ?? [];
    list.push(row);
    byReason.set(reason, list);
  }
  return {
    rows,
    willImport: plan.imported,
    willSkip: plan.rejected,
    // Orders and deliveries always show; the rest only when there are any.
    added: pairs
      .filter(([label, n]) => n > 0 || label === 'New orders')
      .map(([label, n]) => ({ label, value: fmt(n) })),
    skipped: [...byReason].map(([reason, list]) => ({ reason, rows: list })),
    rowsOnExistingOrders: plan.rowsOnExistingOrders,
    unreadable: Object.entries(plan.unreadable)
      .map(([key, { count, example }]) => ({
        label: fieldLabel(key),
        count,
        example,
      }))
      .sort((a, b) => b.count - a.count),
  };
}

/** "Rows 18, 92 and 140", shortened past ten rows. */
export function rowList(rows: number[]): string {
  const shown = rows.slice(0, 10).map(fmt);
  const more = rows.length - shown.length;
  if (rows.length === 1) return `Row ${shown[0]}`;
  if (more > 0) return `Rows ${shown.join(', ')} and ${fmt(more)} more`;
  return `Rows ${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}
