import { beforeEach, describe, expect, it } from 'vitest';
import { IssueSeverity } from '@prisma/client';

import {
  addRecent,
  MAX_RECENT,
  readRecentIssues,
  recentIssuesKey,
  rememberIssue,
  type RecentIssue,
} from '@/lib/recent-issues';

const make = (id: string): RecentIssue => ({
  id,
  title: `Issue ${id}`,
  severity: IssueSeverity.High,
  closed: false,
});

describe('recent issues', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps the newest first, without duplicates, up to the limit', () => {
    let list: RecentIssue[] = [];
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'b']) {
      list = addRecent(list, make(id));
    }
    expect(list.map((i) => i.id)).toEqual(['b', 'f', 'e', 'd', 'c']);
    expect(list).toHaveLength(MAX_RECENT);
  });

  it('keeps each workspace separate', () => {
    rememberIssue('org-1', make('a'));
    rememberIssue('org-2', make('b'));
    expect(readRecentIssues('org-1').map((i) => i.id)).toEqual(['a']);
    expect(readRecentIssues('org-2').map((i) => i.id)).toEqual(['b']);
  });

  it('ignores anything in storage that is not a recent issue', () => {
    window.localStorage.setItem(
      recentIssuesKey('org-1'),
      JSON.stringify([make('a'), { id: 3 }, 'nope']),
    );
    expect(readRecentIssues('org-1').map((i) => i.id)).toEqual(['a']);
    window.localStorage.setItem(recentIssuesKey('org-1'), '{broken');
    expect(readRecentIssues('org-1')).toEqual([]);
  });
});
