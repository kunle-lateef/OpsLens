import type { IssueStatus } from '@prisma/client';

import { describeCauseFeedback } from '@/lib/cause-feedback';

// Pure logic for Issue Detail (Figma "Issue Detail — Desktop", 68:407):
// the lifecycle steps with who moved each one and when, the change column
// in the evidence table, the activity sentences, and the issue's place in
// the open list. No database access, so all of it is unit-tested.

/** One recorded status change, from the audit log. */
export type StatusEvent = {
  status: IssueStatus;
  at: Date;
  by: string | null;
  /** The status it moved from, when the log recorded it. */
  from?: IssueStatus | null;
};

/**
 * 'done' happened; 'skipped' was passed over (the issue jumped ahead or was
 * dismissed early), so it never shows as if it happened; 'current' is
 * where an open issue is now; 'earlier' is a later step the issue reached
 * before someone moved it back (UX audit r3); 'upcoming' is still ahead.
 */
export type StepState = 'done' | 'skipped' | 'current' | 'earlier' | 'upcoming';

export type StatusStep = {
  status: IssueStatus;
  label: string;
  /** For the narrow phone stepper, where "Acknowledged" doesn't fit. */
  shortLabel: string;
  state: StepState;
  at: Date | null;
  by: string | null;
};

const LINE: IssueStatus[] = [
  'Detected',
  'Reviewed',
  'Acknowledged',
  'InProgress',
  'Resolved',
];

const STEP_LABEL: Record<IssueStatus, { label: string; shortLabel: string }> = {
  Detected: { label: 'Detected', shortLabel: 'Detected' },
  Reviewed: { label: 'Reviewed', shortLabel: 'Reviewed' },
  Acknowledged: { label: 'Acknowledged', shortLabel: 'Ackn’d' },
  InProgress: { label: 'In progress', shortLabel: 'In progress' },
  Resolved: { label: 'Resolved', shortLabel: 'Resolved' },
  Dismissed: { label: 'Dismissed', shortLabel: 'Dismissed' },
};

/**
 * The five lifecycle steps for the stepper. A dismissed issue ends on
 * "Dismissed" in place of "Resolved". Each step's time and person are the
 * latest audit-log move into that status; Detected is always OpsLens at
 * detection, even if the issue was later moved back to it. A step the issue passed without a recorded move is 'skipped',
 * never shown as done. A step past the current one that the audit log shows
 * the issue reached before it was moved back is 'earlier', with that move's
 * time and person; only recorded moves count, never a stored timestamp.
 */
export function buildStatusSteps(
  issue: {
    status: IssueStatus;
    detectedAt: Date;
    acknowledgedAt: Date | null;
    resolvedAt: Date | null;
  },
  events: StatusEvent[],
): StatusStep[] {
  const line: IssueStatus[] =
    issue.status === 'Dismissed' ? [...LINE.slice(0, 4), 'Dismissed'] : LINE;
  const currentIndex = line.indexOf(issue.status);
  const isClosed = issue.status === 'Resolved' || issue.status === 'Dismissed';

  return line.map((status, index) => {
    const latest = events
      .filter((event) => event.status === status)
      .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
    const fallbackAt =
      status === 'Detected'
        ? issue.detectedAt
        : status === 'Acknowledged'
          ? issue.acknowledgedAt
          : status === 'Resolved'
            ? issue.resolvedAt
            : null;
    // Detected is always the moment OpsLens raised the issue — a later move
    // back to Needs review shows in Activity, not here.
    const at =
      status === 'Detected' ? issue.detectedAt : (latest?.at ?? fallbackAt);
    const by = status === 'Detected' ? 'OpsLens' : latest ? latest.by : null;

    let state: StepState;
    if (index > currentIndex) state = latest ? 'earlier' : 'upcoming';
    else if (index === currentIndex) state = isClosed ? 'done' : 'current';
    else state = at ? 'done' : 'skipped';

    return {
      status,
      ...STEP_LABEL[status],
      state,
      at:
        state === 'upcoming' || state === 'skipped'
          ? null
          : state === 'earlier'
            ? latest!.at
            : at,
      by:
        state === 'upcoming' || state === 'skipped'
          ? null
          : state === 'earlier'
            ? latest!.by
            : by,
    };
  });
}

const CLOSED: IssueStatus[] = ['Resolved', 'Dismissed'];

/**
 * The latest move out of Resolved or Dismissed, for the "Reopened" line
 * under the steps (UX audit r3). Null while the issue is closed, or when it
 * was never closed and moved back.
 */
export function latestReopen(
  status: IssueStatus,
  events: StatusEvent[],
): (StatusEvent & { from: IssueStatus }) | null {
  if (CLOSED.includes(status)) return null;
  const reopen = events
    .filter(
      (event): event is StatusEvent & { from: IssueStatus } =>
        !!event.from &&
        CLOSED.includes(event.from) &&
        !CLOSED.includes(event.status),
    )
    .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
  return reopen ?? null;
}

/**
 * The change column: "+133%", "−7%", "No change", or null when there's no
 * baseline to compare with (a zero baseline has no meaningful percentage).
 */
export function formatChange(
  metricValue: number | null,
  comparisonValue: number | null,
): string | null {
  if (metricValue === null || comparisonValue === null) return null;
  if (comparisonValue === 0) return null;
  const percent = Math.round(
    ((metricValue - comparisonValue) / Math.abs(comparisonValue)) * 100,
  );
  if (percent === 0) return 'No change';
  return `${percent > 0 ? '+' : '−'}${Math.abs(percent).toLocaleString('en-GB')}%`;
}

/**
 * Who an audit row says acted. The app writes every audit row with the
 * person who acted, and OpsLens's own work (detecting the issue) is added
 * by the page, not stored here. So a row with no person was written outside
 * the app, and naming OpsLens would make a manual edit look like the AI
 * overriding someone (UX audit finding t6).
 */
export function activityActor(user: { name: string | null } | null): string {
  if (!user) return 'Someone';
  return user.name ?? 'A teammate';
}

const STATUS_ACTIVITY: Record<IssueStatus, string> = {
  Detected: 'moved this back to Needs review',
  Reviewed: 'reviewed this',
  Acknowledged: 'acknowledged this',
  InProgress: 'moved this to In progress',
  Resolved: 'marked this resolved',
  Dismissed: 'dismissed this',
};

const DECISION_VERB: Record<string, string> = {
  Accepted: 'accepted',
  Rejected: 'rejected',
  Modified: 'marked as modified',
  Dismissed: 'dismissed',
  Completed: 'marked as completed',
};

/**
 * What an audit entry did, as the part after the person's name: "moved
 * this to In progress", "accepted “Reroute via Apapa”".
 */
export function describeActivity(
  entry: {
    action: string;
    entityId: string;
    previousValue?: unknown;
    newValue: unknown;
  },
  recommendationTitles: Map<string, string>,
): string {
  const newValue = entry.newValue as Record<string, unknown> | null;
  const status = typeof newValue?.status === 'string' ? newValue.status : null;

  if (entry.action === 'issue.status_changed') {
    return (
      (status && STATUS_ACTIVITY[status as IssueStatus]) ?? 'changed the status'
    );
  }
  if (entry.action === 'issue.assigned') {
    const name =
      typeof newValue?.assigneeName === 'string' ? newValue.assigneeName : null;
    return newValue?.assigneeId
      ? `assigned this to ${name ?? 'a teammate'}`
      : 'unassigned this';
  }
  if (entry.action === 'issue.cause_feedback') {
    return describeCauseFeedback(entry.previousValue, entry.newValue);
  }
  if (entry.action === 'recommendation.decided') {
    const title = recommendationTitles.get(entry.entityId);
    const subject = title ? `“${title}”` : 'a suggested next step';
    const verb = status ? DECISION_VERB[status] : undefined;
    if (!verb) return `decided on ${subject}`;
    // "marked “X” as modified" reads better than "marked as modified “X”".
    return verb.startsWith('marked ')
      ? `marked ${subject} ${verb.slice('marked '.length)}`
      : `${verb} ${subject}`;
  }
  return entry.action.replace(/[._]/g, ' ');
}

/** Where an issue sits in the open list, for "2 of 7" and its arrows. */
export function issuePosition(
  orderedIds: string[],
  id: string,
): {
  position: number;
  total: number;
  previousId: string | null;
  nextId: string | null;
} | null {
  const index = orderedIds.indexOf(id);
  if (index === -1) return null;
  return {
    position: index + 1,
    total: orderedIds.length,
    previousId: orderedIds[index - 1] ?? null,
    nextId: orderedIds[index + 1] ?? null,
  };
}

/** How long an issue has been open: "under a day", "1 day", "12 days". */
export function formatOpenFor(detectedAt: Date, now: Date): string {
  const days = Math.floor(
    (now.getTime() - detectedAt.getTime()) / (24 * 60 * 60 * 1000),
  );
  if (days < 1) return 'under a day';
  return days === 1 ? '1 day' : `${days.toLocaleString('en-GB')} days`;
}
