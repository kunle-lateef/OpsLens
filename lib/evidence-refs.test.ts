import { describe, expect, it } from 'vitest';

import { eventRefs, resolveEventRefs, resolveRowRefs } from './evidence-refs';

const refs = eventRefs(['ev-a', 'ev-b', 'ev-c']);

describe('eventRefs', () => {
  it('numbers events from E1', () => {
    expect([...refs.entries()]).toEqual([
      ['E1', 'ev-a'],
      ['E2', 'ev-b'],
      ['E3', 'ev-c'],
    ]);
  });
});

describe('resolveEventRefs', () => {
  it('maps refs to ids, deduplicated, tolerating case and spaces', () => {
    expect(resolveEventRefs(['E2', ' e1 ', 'E2'], refs)).toEqual({
      ok: true,
      ids: ['ev-b', 'ev-a'],
    });
  });

  it('accepts a row that cites nothing', () => {
    expect(resolveEventRefs([], refs)).toEqual({ ok: true, ids: [] });
  });

  it('rejects a ref it never gave out', () => {
    expect(resolveEventRefs(['E1', 'E9', 'ev-a'], refs)).toEqual({
      ok: false,
      unknown: ['E9', 'ev-a'],
    });
  });
});

describe('resolveRowRefs', () => {
  it('fails every row when one row has a bad ref', () => {
    expect(
      resolveRowRefs([{ recordRefs: ['E1'] }, { recordRefs: ['E4'] }], refs),
    ).toEqual({ ok: false, unknown: ['E4'] });
  });

  it('returns ids per row', () => {
    expect(
      resolveRowRefs([{ recordRefs: ['E1', 'E3'] }, { recordRefs: [] }], refs),
    ).toEqual({ ok: true, ids: [['ev-a', 'ev-c'], []] });
  });
});
