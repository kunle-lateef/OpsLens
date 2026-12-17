import { describe, expect, it } from 'vitest';

import {
  DATA_TYPES,
  completenessText,
  csvCell,
  dataTypeByKey,
  formatFileTime,
  gapSentence,
  keyFieldOf,
  sourceStatus,
  toCsv,
  weakestField,
} from './data-sources';

const deliveries = dataTypeByKey('deliveries')!;
const inventory = dataTypeByKey('inventory')!;
const suppliers = dataTypeByKey('suppliers')!;

describe('DATA_TYPES', () => {
  it('lists every type once, with key fields it can look up', () => {
    const keys = DATA_TYPES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keyFieldOf(deliveries, 'deliveredAt')?.appliesWhenStatus).toBe(
      'delivered',
    );
    expect(keyFieldOf(deliveries, 'nope')).toBeUndefined();
  });
});

describe('weakestField', () => {
  it('picks the least-filled field and skips ones with no rows', () => {
    const weakest = weakestField(deliveries, [
      { field: 'dispatchedAt', applicable: 100, missing: 5 },
      { field: 'deliveredAt', applicable: 80, missing: 20 },
    ]);
    expect(weakest).toMatchObject({
      field: 'deliveredAt',
      label: 'delivered date',
      share: 0.75,
    });
    expect(
      weakestField(deliveries, [
        { field: 'dispatchedAt', applicable: 0, missing: 0 },
      ]),
    ).toBeNull();
  });
});

describe('sourceStatus', () => {
  const gap = (share: number) => ({
    field: 'x',
    label: 'x',
    applicable: 10,
    missing: 0,
    share,
  });

  it('flags a gap below 90% even for types files can’t feed', () => {
    expect(sourceStatus(deliveries, 10, gap(0.89))).toBe('gap');
    expect(sourceStatus(inventory, 10, gap(0.5))).toBe('gap');
  });

  it('separates no-file, up-to-date and not-importable', () => {
    expect(sourceStatus(deliveries, 0, null)).toBe('no-file');
    expect(sourceStatus(deliveries, 10, gap(0.9))).toBe('up-to-date');
    expect(sourceStatus(suppliers, 3, null)).toBe('up-to-date');
    expect(sourceStatus(deliveries, 10, gap(0.95), true)).toBe('out-of-date');
    // A gap outranks being out of date: it's the more specific problem.
    expect(sourceStatus(deliveries, 10, gap(0.5), true)).toBe('gap');
    expect(sourceStatus(inventory, 10, gap(1))).toBe('not-importable');
  });
});

describe('gapSentence', () => {
  const base = {
    field: 'deliveredAt',
    label: 'delivered date',
    applicable: 2000,
    share: 0.7,
  };

  it('reads as a sentence, singular and plural', () => {
    expect(gapSentence(deliveries, { ...base, missing: 612 })).toBe(
      '612 deliveries have no delivered date',
    );
    expect(gapSentence(deliveries, { ...base, missing: 1 })).toBe(
      '1 delivery has no delivered date',
    );
    expect(
      gapSentence(dataTypeByKey('orders')!, {
        ...base,
        label: 'order total',
        missing: 1,
      }),
    ).toBe('1 order has no order total');
  });
});

describe('completenessText', () => {
  it('never rounds a gap up to 100%', () => {
    expect(completenessText(0.999)).toBe('99% complete');
    expect(completenessText(0.826)).toBe('82% complete');
    expect(completenessText(1)).toBe('100% complete');
  });
});

describe('csvCell / toCsv', () => {
  it('neutralises formulas and quotes where needed', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('@SUM')).toBe("'@SUM");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(42)).toBe('42');
  });

  it('joins rows with CRLF', () => {
    expect(toCsv(['A', 'B'], [['1', null]])).toBe('A,B\r\n1,');
  });
});

describe('formatFileTime', () => {
  const now = new Date('2026-12-04T10:00:00Z');

  it('says Today, Yesterday, or the date', () => {
    expect(formatFileTime(new Date('2026-12-04T06:46:00Z'), now, 'UTC')).toBe(
      'Today 06:46',
    );
    expect(formatFileTime(new Date('2026-12-03T18:02:00Z'), now, 'UTC')).toBe(
      'Yesterday 18:02',
    );
    expect(formatFileTime(new Date('2026-09-12T08:00:00Z'), now, 'UTC')).toBe(
      '12 Sept',
    );
    expect(formatFileTime(new Date('2025-09-12T08:00:00Z'), now, 'UTC')).toBe(
      '12 Sept 2025',
    );
  });

  it('uses the organization’s time zone for the day', () => {
    // 23:30 UTC on the 3rd is already the 4th in Lagos (UTC+1).
    expect(
      formatFileTime(new Date('2026-12-03T23:30:00Z'), now, 'Africa/Lagos'),
    ).toBe('Today 00:30');
  });
});
