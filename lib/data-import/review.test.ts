import { describe, expect, it } from 'vitest';

import type { NormalizationPlan } from './normalize';
import { rowList, summariseImportPlan } from './review';

function plan(over: Partial<NormalizationPlan>): NormalizationPlan {
  return {
    customersToCreate: [],
    warehousesToCreate: [],
    suppliersToCreate: [],
    ordersToCreate: [],
    ordersToUpdate: [],
    deliveriesToCreate: [],
    invoicesToCreate: [],
    complaintsToCreate: [],
    eventsToCreate: [],
    imported: 0,
    rejected: 0,
    errors: [],
    skippedRows: [],
    unreadable: {},
    rowsOnExistingOrders: 0,
    ...over,
  };
}

describe('summariseImportPlan', () => {
  it('uses the plan’s own counts and groups skipped rows by reason', () => {
    const review = summariseImportPlan(
      5,
      plan({
        imported: 3,
        rejected: 2,
        deliveriesToCreate: [{} as never, {} as never],
        skippedRows: [
          { row: 4, reason: 'no customer' },
          { row: 5, reason: 'no customer' },
        ],
        unreadable: { 'Delivery.deliveredAt': { count: 2, example: 'tbc' } },
      }),
    );
    expect(review).toMatchObject({ rows: 5, willImport: 3, willSkip: 2 });
    expect(review.added).toEqual([
      { label: 'New orders', value: '0' },
      { label: 'Deliveries', value: '2' },
    ]);
    expect(review.skipped).toEqual([{ reason: 'no customer', rows: [4, 5] }]);
    expect(review.unreadable).toEqual([
      { label: 'Delivered date', count: 2, example: 'tbc' },
    ]);
  });
});

describe('rowList', () => {
  it('reads naturally and shortens long lists', () => {
    expect(rowList([7])).toBe('Row 7');
    expect(rowList([18, 92, 140])).toBe('Rows 18, 92 and 140');
    expect(rowList(Array.from({ length: 13 }, (_, i) => i + 1))).toBe(
      'Rows 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 3 more',
    );
  });
});
