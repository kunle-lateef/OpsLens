import { describe, expect, it } from 'vitest';

import {
  UNMAPPED,
  duplicateTargets,
  mappingGroup,
  qualityPreview,
  suggestedKey,
  targetLabel,
  unresolvedChecks,
  type ReviewMapping,
} from './mapping-review';

function mapping(
  id: string,
  sourceField: string,
  target: string | null,
  confidence: number | null,
  emptyCount: number | null = 0,
): ReviewMapping {
  const [targetEntity, targetField] = target ? target.split('.') : [null, null];
  return {
    id,
    sourceField,
    targetEntity,
    targetField,
    confidence,
    sampleValues: [],
    emptyCount,
  };
}

const orderId = mapping('1', 'order_id', 'Order.externalId', 0.95);
const delivered = mapping(
  '2',
  'delivered_ts',
  'Delivery.deliveredAt',
  0.6,
  612,
);
const notes = mapping('3', 'notes', null, null, 10);
const all = [orderId, delivered, notes];
const initial = Object.fromEntries(all.map((m) => [m.id, suggestedKey(m)]));

describe('mappingGroup', () => {
  it('groups by how sure the suggestion is', () => {
    expect(mappingGroup(orderId)).toBe('matched');
    expect(mappingGroup(mapping('x', 'y', 'Order.status', 0.9))).toBe(
      'matched',
    );
    expect(mappingGroup(delivered)).toBe('check');
    expect(mappingGroup(notes)).toBe('unmapped');
  });
});

describe('targetLabel', () => {
  it('names known targets only', () => {
    expect(targetLabel('Delivery.deliveredAt')).toBe('Delivered date');
    expect(targetLabel(UNMAPPED)).toBeNull();
    expect(targetLabel('Order.nope')).toBeNull();
  });
});

describe('unresolvedChecks', () => {
  it('clears a partial match once it is confirmed or changed', () => {
    expect(unresolvedChecks(all, initial, new Set())).toEqual([delivered]);
    expect(unresolvedChecks(all, initial, new Set(['2']))).toEqual([]);
    expect(
      unresolvedChecks(all, { ...initial, '2': UNMAPPED }, new Set()),
    ).toEqual([]);
  });
});

describe('qualityPreview', () => {
  it('counts filled cells across mapped columns only', () => {
    const preview = qualityPreview(all, initial, 2000);
    expect(preview.mappedColumns).toBe(2);
    // (4000 cells − 612 empty) ÷ 4000; the unmapped notes column is ignored.
    expect(preview.completeness).toBeCloseTo(0.847);
    expect(preview.warnings).toEqual([
      {
        sourceField: 'delivered_ts',
        target: 'Delivered date',
        emptyCount: 612,
      },
    ]);
  });

  it('is unknown without a row count or an empty count', () => {
    expect(qualityPreview(all, initial, null).completeness).toBeNull();
    const old = mapping('4', 'status', 'Order.status', 0.95, null);
    expect(
      qualityPreview([old], { '4': 'Order.status' }, 10).completeness,
    ).toBeNull();
  });
});

describe('duplicateTargets', () => {
  it('finds columns sent to the same field', () => {
    const duplicates = duplicateTargets(all, {
      ...initial,
      '3': 'Order.externalId',
    });
    expect([...duplicates]).toEqual([
      ['Order.externalId', ['order_id', 'notes']],
    ]);
    expect(duplicateTargets(all, initial).size).toBe(0);
  });
});
