import { describe, expect, it } from 'vitest';

import { listEnd } from './list-end';

describe('listEnd (UX audit m3)', () => {
  it('says all caught up when nothing waits on a decision', () => {
    expect(
      listEnd({ shown: 1, open: 1, pending: 0, through: 'Sun 13 Sept' }),
    ).toEqual({
      caughtUp: true,
      title: 'All caught up',
      body: 'Nothing is waiting on your decision.',
      meta: 'Data through Sun 13 Sept',
    });
  });

  it('marks the end and repeats what waits when a decision is pending', () => {
    expect(
      listEnd({ shown: 7, open: 7, pending: 2, through: 'Sun 13 Sept' }),
    ).toEqual({
      caughtUp: false,
      title: 'That’s all 7 open issues',
      body: null,
      meta: '2 decisions still waiting · Data through Sun 13 Sept',
    });
    expect(listEnd({ shown: 1, open: 1, pending: 1, through: null })).toEqual({
      caughtUp: false,
      title: 'That’s all 1 open issue',
      body: null,
      meta: '1 decision still waiting',
    });
  });

  it('never says "all" when the list shows only the top few', () => {
    expect(
      listEnd({ shown: 5, open: 7, pending: 1, through: null })?.title,
    ).toBe('That’s the top 5 of 7 open issues');
  });

  it('leaves an empty list to its empty state', () => {
    expect(listEnd({ shown: 0, open: 0, pending: 0, through: null })).toBe(
      null,
    );
  });
});
