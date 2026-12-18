import { describe, expect, it } from 'vitest';

import { parseCsvText } from './csv';
import { exampleCsv } from './example-csv';
import { suggestMapping } from './suggest-mapping';
import { TARGET_FIELDS } from './target-fields';

describe('exampleCsv', () => {
  const { headers, rows } = parseCsvText(exampleCsv());

  it('has a column for every field OpsLens reads, each matching by name', () => {
    expect(headers).toHaveLength(TARGET_FIELDS.length);
    headers.forEach((header, i) => {
      const s = suggestMapping(header);
      expect(s?.entity).toBe(TARGET_FIELDS[i].entity);
      expect(s?.field).toBe(TARGET_FIELDS[i].field);
      expect(s?.confidence).toBeGreaterThanOrEqual(0.95);
    });
  });

  it('gives every row a customer', () => {
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row.customer_name).toBeTruthy();
  });
});
