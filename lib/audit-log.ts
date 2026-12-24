// Settings → Audit log: the human decisions and changes recorded in
// AuditLog, filtered, described in words and grouped by day. The pure parts
// (filters, describeAuditEntry, dayKey) are tested; loadAuditLog is the one
// query, shared by the page and its CSV export.

import type { IssueStatus } from '@prisma/client';

import { describeCauseFeedback } from '@/lib/cause-feedback';
import { db } from '@/lib/db';
import { ISSUE_STATUS_LABEL } from '@/lib/issues-feed';

import { AUDIT_CATEGORIES, type AuditFilters } from '@/lib/audit-log-filters';

export * from '@/lib/audit-log-filters';

const MAX_ROWS = 1_000;

/** Who and what the filters match, before the period. */
function auditWhere(organizationId: string, filters: AuditFilters) {
  return {
    organizationId,
    userId: filters.person ?? { not: null },
    ...(filters.category
      ? { action: { in: [...AUDIT_CATEGORIES[filters.category].actions] } }
      : {}),
  };
}

/**
 * The newest entry matching the person and action filters, whatever the
 * period — for saying when it was when a period hides everything (UX audit
 * p3). Same organization scoping as loadAuditLog.
 */
export async function latestAuditEntryAt(
  organizationId: string,
  filters: AuditFilters,
): Promise<Date | null> {
  const latest = await db.auditLog.findFirst({
    where: auditWhere(organizationId, filters),
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  return latest?.createdAt ?? null;
}

/** Actions whose entityId is the issue itself. */
const ISSUE_ACTIONS = ['issue.status_changed', 'issue.cause_feedback'];

type Json = Record<string, unknown> | null;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

const DECISION_VERB: Record<string, string> = {
  Accepted: 'accepted',
  Rejected: 'rejected',
  Modified: 'marked as modified',
  Dismissed: 'dismissed',
  Completed: 'marked as completed',
};

/**
 * What an entry did, as the part after the person's name. The issue it
 * concerns is shown separately as a link, so this doesn't repeat it.
 */
export function describeAuditEntry(
  entry: {
    action: string;
    previousValue: unknown;
    newValue: unknown;
    metadata: unknown;
  },
  recommendationTitle?: string | null,
): string {
  const before = entry.previousValue as Json;
  const after = entry.newValue as Json;
  const meta = entry.metadata as Json;
  const status = text(after?.status);
  const name = text(meta?.name) ?? 'a member';

  switch (entry.action) {
    case 'issue.status_changed': {
      const label = status ? ISSUE_STATUS_LABEL[status as IssueStatus] : null;
      return label ? `moved an issue to ${label}` : 'changed an issue’s status';
    }
    case 'issue.cause_feedback':
      return describeCauseFeedback(entry.previousValue, entry.newValue);
    case 'recommendation.decided': {
      const subject = recommendationTitle
        ? `“${recommendationTitle}”`
        : 'a suggested next step';
      const verb = status ? DECISION_VERB[status] : undefined;
      if (!verb) return `decided on ${subject}`;
      return verb.startsWith('marked ')
        ? `marked ${subject} ${verb.slice('marked '.length)}`
        : `${verb} ${subject}`;
    }
    case 'member.invited':
      return `invited ${text(after?.email) ?? 'someone'} as ${text(after?.role) ?? 'a member'}`;
    case 'member.invite_revoked':
      return 'cancelled an invite';
    case 'member.joined':
      return `joined as ${text(after?.role) ?? 'a member'}`;
    case 'member.role_changed': {
      const from = text(before?.role);
      const to = text(after?.role);
      return to
        ? `changed ${name}’s role${from ? ` from ${from}` : ''} to ${to}`
        : `changed ${name}’s role`;
    }
    case 'member.removed':
      return `removed ${name}`;
    case 'workspace.updated': {
      const wasOn = before?.weeklyReportEnabled;
      const isOn = after?.weeklyReportEnabled;
      if (typeof wasOn === 'boolean' && typeof isOn === 'boolean') {
        const onlyThis = ['name', 'industry', 'timezone'].every(
          (key) => before?.[key] === after?.[key],
        );
        if (wasOn !== isOn) {
          const change = `turned automatic weekly reports ${isOn ? 'on' : 'off'}`;
          return onlyThis
            ? change
            : `updated the workspace settings and ${change}`;
        }
      }
      return 'updated the workspace settings';
    }
    default:
      return entry.action.replace(/[._]/g, ' ');
  }
}

/** The calendar day an instant falls on in `timeZone`, as YYYY-MM-DD. */
export function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export type AuditRow = {
  id: string;
  at: Date;
  person: string;
  description: string;
  issue: { id: string; title: string } | null;
};

/**
 * Entries made by a person (not the system) in this organization, newest
 * first. Issue titles come from this organization only.
 */
export async function loadAuditLog(
  organizationId: string,
  filters: AuditFilters,
  now: Date,
): Promise<{ rows: AuditRow[]; truncated: boolean }> {
  const entries = await db.auditLog.findMany({
    where: {
      ...auditWhere(organizationId, filters),
      ...(filters.days
        ? {
            createdAt: {
              gte: new Date(now.getTime() - filters.days * 24 * 60 * 60 * 1000),
            },
          }
        : {}),
    },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: MAX_ROWS + 1,
  });
  const truncated = entries.length > MAX_ROWS;
  const shown = entries.slice(0, MAX_ROWS);

  const recommendationIds = shown
    .filter((e) => e.action === 'recommendation.decided')
    .map((e) => e.entityId);
  const recommendations = recommendationIds.length
    ? await db.recommendation.findMany({
        where: { id: { in: recommendationIds }, organizationId },
        select: { id: true, title: true, issueId: true },
      })
    : [];
  const recommendationById = new Map(recommendations.map((r) => [r.id, r]));

  const issueIds = new Set<string>();
  for (const entry of shown) {
    if (ISSUE_ACTIONS.includes(entry.action)) issueIds.add(entry.entityId);
    const rec = recommendationById.get(entry.entityId);
    if (entry.action === 'recommendation.decided' && rec?.issueId) {
      issueIds.add(rec.issueId);
    }
  }
  const issues = issueIds.size
    ? await db.issue.findMany({
        where: { id: { in: [...issueIds] }, organizationId },
        select: { id: true, title: true },
      })
    : [];
  const issueById = new Map(issues.map((i) => [i.id, i]));

  const rows = shown.map((entry) => {
    const rec =
      entry.action === 'recommendation.decided'
        ? recommendationById.get(entry.entityId)
        : undefined;
    const issueId = ISSUE_ACTIONS.includes(entry.action)
      ? entry.entityId
      : (rec?.issueId ?? null);
    return {
      id: entry.id,
      at: entry.createdAt,
      person: entry.user?.name ?? entry.user?.email ?? 'Someone',
      description: describeAuditEntry(entry, rec?.title),
      issue: (issueId && issueById.get(issueId)) || null,
    };
  });
  return { rows, truncated };
}
