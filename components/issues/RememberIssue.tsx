'use client';

import { useEffect } from 'react';

import { rememberIssue, type RecentIssue } from '@/lib/recent-issues';

/** Adds this issue to the search dialog's Recent group, in this browser. */
export function RememberIssue({
  organizationId,
  issue,
}: {
  organizationId: string;
  issue: RecentIssue;
}) {
  const { id, title, severity, closed } = issue;
  useEffect(() => {
    rememberIssue(organizationId, { id, title, severity, closed });
  }, [organizationId, id, title, severity, closed]);
  return null;
}
