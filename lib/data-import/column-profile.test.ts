import { describe, expect, it } from 'vitest';

import { SAMPLE_MAX_LENGTH, profileColumns } from './column-profile';

describe('profileColumns', () => {
  it('keeps up to 3 distinct non-empty samples in file order', () => {
    const rows = [
      { carrier: 'DHL' },
      { carrier: ' DHL ' },
      { carrier: '' },
      { carrier: 'GIG' },
      { carrier: 'Kwik' },
      { carrier: 'Sendbox' },
      {},
    ];
    expect(profileColumns(['carrier'], rows)).toEqual({
      carrier: { sampleValues: ['DHL', 'GIG', 'Kwik'], emptyCount: 2 },
    });
  });

  it('counts whitespace-only and missing cells as empty', () => {
    const result = profileColumns(['a', 'b'], [{ a: '  ' }, { b: 'x' }]);
    expect(result.a).toEqual({ sampleValues: [], emptyCount: 2 });
    expect(result.b).toEqual({ sampleValues: ['x'], emptyCount: 1 });
  });

  it('clips long values', () => {
    const long = 'x'.repeat(SAMPLE_MAX_LENGTH + 10);
    const [sample] = profileColumns(['note'], [{ note: long }]).note
      .sampleValues;
    expect(sample).toHaveLength(SAMPLE_MAX_LENGTH);
    expect(sample.endsWith('…')).toBe(true);
  });
});
