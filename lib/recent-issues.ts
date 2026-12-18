import type { IssueSeverity } from '@prisma/client';

/** An issue as the search dialog's Recent group shows it. */
export type RecentIssue = {
  id: string;
  title: string;
  severity: IssueSeverity;
  closed: boolean;
};

export const MAX_RECENT = 5;

// Kept in this browser only, per organization, so one workspace's issues
// never show in another's search. Nothing is sent to the server.
export function recentIssuesKey(organizationId: string) {
  return `opslens:recent-issues:${organizationId}`;
}

/** Newest first, no duplicates, at most MAX_RECENT. */
export function addRecent(list: RecentIssue[], issue: RecentIssue) {
  return [issue, ...list.filter((i) => i.id !== issue.id)].slice(0, MAX_RECENT);
}

function isRecentIssue(value: unknown): value is RecentIssue {
  const v = value as Record<string, unknown> | null;
  return (
    typeof v?.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.severity === 'string' &&
    typeof v.closed === 'boolean'
  );
}

export function readRecentIssues(organizationId: string): RecentIssue[] {
  try {
    const raw = window.localStorage.getItem(recentIssuesKey(organizationId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(isRecentIssue).slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

export function rememberIssue(organizationId: string, issue: RecentIssue) {
  try {
    window.localStorage.setItem(
      recentIssuesKey(organizationId),
      JSON.stringify(addRecent(readRecentIssues(organizationId), issue)),
    );
  } catch {
    // Storage full or blocked: Recent just stays as it was.
  }
}
