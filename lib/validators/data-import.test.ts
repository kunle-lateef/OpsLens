import { describe, expect, it } from 'vitest';

import { confirmMappingsSchema } from './data-import';

const input = (targetEntity: string | null, targetField: string | null) => ({
  dataImportId: 'imp-1',
  mappings: [{ mappingId: 'm-1', targetEntity, targetField }],
});

describe('confirmMappingsSchema', () => {
  it('accepts a known target or no target', () => {
    expect(
      confirmMappingsSchema.safeParse(input('Delivery', 'deliveredAt')).success,
    ).toBe(true);
    expect(confirmMappingsSchema.safeParse(input(null, null)).success).toBe(
      true,
    );
  });

  it('rejects targets the form never offers', () => {
    expect(
      confirmMappingsSchema.safeParse(input('Organization', 'id')).success,
    ).toBe(false);
    expect(
      confirmMappingsSchema.safeParse(input('Delivery', null)).success,
    ).toBe(false);
    expect(
      confirmMappingsSchema.safeParse(input(null, 'deliveredAt')).success,
    ).toBe(false);
  });
});
