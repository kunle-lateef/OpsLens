import { notFound } from 'next/navigation';
import Link from 'next/link';
import { RoleName, type IssueStatus } from '@prisma/client';

import { IssueAskPanel } from '@/components/assistant/IssueAskPanel';
import { ArrowLeft, ArrowRight } from '@/components/ui/icons';
import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { CausalChain } from '@/components/issues/CausalChain';
import { CauseFeedback } from '@/components/issues/CauseFeedback';
import { EvidencePanel } from '@/components/issues/EvidencePanel';
import { recordCountOf } from '@/lib/evidence-records';
import { IssueProperties } from '@/components/issues/IssueProperties';
import { KeyFacts, type KeyFact } from '@/components/issues/KeyFacts';
import { PriorityFacts } from '@/components/issues/PriorityFacts';
import { MobileDecisionBar } from '@/components/issues/MobileDecisionBar';
import { RecommendationCard } from '@/components/issues/RecommendationCard';
import { RememberIssue } from '@/components/issues/RememberIssue';
import { StatusStepper } from '@/components/issues/StatusStepper';
import { track } from '@/lib/analytics';
import { issueQuestions } from '@/lib/assistant';
import { evidenceFacts } from '@/lib/assistant-facts';
import { getSession } from '@/lib/auth';
import { hasMinimumRole } from '@/lib/authz';
import { getAssignableMembers } from '@/lib/issue-members';
import { formatMoney, formatWhen } from '@/lib/brief-format';
import { isCauseAnswer } from '@/lib/cause-feedback';
import { cn } from '@/lib/cn';
import { db } from '@/lib/db';
import {
  activityActor,
  buildStatusSteps,
  describeActivity,
  formatOpenFor,
  issuePosition,
  latestReopen,
  type StatusEvent,
} from '@/lib/issue-detail';
import {
  FEED_ISSUE_SELECT,
  ISSUE_STATUS_LABEL,
  departmentForInsightType,
  isClosed,
  sortIssues,
  toFeedIssue,
} from '@/lib/issues-feed';

const ISSUE_STATUSES: IssueStatus[] = [
  'Detected',
  'Reviewed',
  'Acknowledged',
  'InProgress',
  'Resolved',
  'Dismissed',
];

const CONFIDENCE_LABEL = {
  High: 'High',
  Medium: 'Medium',
  Low: 'Low',
  InsufficientEvidence: 'Not enough evidence',
} as const;

const DECISION_LABEL: Record<string, string> = {
  Accepted: 'Accepted',
  Rejected: 'Rejected',
  Modified: 'Modified',
  Dismissed: 'Dismissed',
  Completed: 'Completed',
};

function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function firstName(name: string) {
  return name.split(' ')[0] ?? name;
}

function statusOf(value: unknown): IssueStatus | null {
  const status = (value as Record<string, unknown> | null)?.status;
  return ISSUE_STATUSES.includes(status as IssueStatus)
    ? (status as IssueStatus)
    : null;
}

// Issue Detail (Figma "Issue Detail — Desktop", 68:407; mobile 215:419):
// the moment a user's trust in OpsLens is made or broken. The document
// runs header → summary → evidence → likely cause → decision → activity,
// keeping what the data shows, what OpsLens inferred, and what a person
// decided visibly apart. The priority rail sits beside it from xl up and
// drops below the decision on narrower screens.
export default async function IssueDetailPage({
  params,
}: {
  params: Promise<{ issueId: string }>;
}) {
  const { issueId } = await params;
  const session = await getSession();
  const { organizationId, id: currentUserId, roleName } = session!.user;
  const canEdit = hasMinimumRole(roleName, RoleName.Analyst);

  // Scoped by organization in the query itself, never by the route param.
  const issue = await db.issue.findFirst({
    where: { id: issueId, organizationId },
    include: {
      insight: {
        include: {
          evidence: {
            orderBy: { relevanceScore: { sort: 'desc', nulls: 'last' } },
            include: { _count: { select: { records: true } } },
          },
        },
      },
      recommendations: { orderBy: { createdAt: 'desc' } },
      assignee: { select: { id: true, name: true } },
    },
  });
  if (!issue) notFound();

  const recommendationIds = issue.recommendations.map((r) => r.id);
  const [auditLog, openIssues, organization, members, causeFeedback] =
    await Promise.all([
      db.auditLog.findMany({
        where: {
          organizationId,
          OR: [
            { entityType: 'Issue', entityId: issue.id },
            {
              entityType: 'Recommendation',
              entityId: { in: recommendationIds },
            },
          ],
        },
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } },
      }),
      db.issue.findMany({
        where: { organizationId, status: { notIn: ['Resolved', 'Dismissed'] } },
        select: FEED_ISSUE_SELECT,
      }),
      db.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, timezone: true },
      }),
      getAssignableMembers(organizationId),
      db.feedback.findMany({
        where: {
          organizationId,
          targetType: 'Insight',
          targetId: issue.insight.id,
        },
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } },
      }),
    ]);

  track('issue_opened', { organizationId, issueId: issue.id });

  const timeZone = organization?.timezone ?? 'UTC';
  const now = new Date();
  const closed = isClosed(issue.status);
  const department = departmentForInsightType(issue.insight.type);
  const actorName = (entry: (typeof auditLog)[number]) =>
    activityActor(
      entry.userId === null ? null : (entry.user ?? { name: null }),
    );

  // Same ranking as the Issues list, so "2 of 7" matches what's there.
  const position = closed
    ? null
    : issuePosition(
        sortIssues(openIssues.map(toFeedIssue), 'priority').map((i) => i.id),
        issue.id,
      );

  const statusEvents: StatusEvent[] = auditLog.flatMap((entry) => {
    const status =
      entry.action === 'issue.status_changed' ? statusOf(entry.newValue) : null;
    return status
      ? [
          {
            status,
            at: entry.createdAt,
            by: actorName(entry),
            from: statusOf(entry.previousValue),
          },
        ]
      : [];
  });
  const steps = buildStatusSteps(issue, statusEvents).map((step) => ({
    ...step,
    detail: step.at
      ? [
          step.state === 'earlier' && 'Earlier',
          formatWhen(now, step.at, timeZone),
          step.by && firstName(step.by),
        ]
          .filter(Boolean)
          .join(' · ')
      : null,
  }));
  // A move out of Resolved or Dismissed, said once under the steps (r3).
  const reopen = latestReopen(issue.status, statusEvents);
  const closedStep = closed ? steps[steps.length - 1] : null;

  const signals = issue.insight.evidence.filter(
    (e) => e.sourceType !== 'contributing_factor',
  );
  // Every row stays in one evidence table, so this page and the Issues
  // side panel count the same rows; contributing factors are marked there
  // and listed again under Likely cause.
  const evidenceRows = issue.insight.evidence.map((e) => ({
    id: e.id,
    sourceType: e.sourceType,
    description: e.description,
    metricValue: e.metricValue,
    comparisonValue: e.comparisonValue,
    period: e.period,
    recordCount: recordCountOf(e),
    supportsCause: e.sourceType === 'contributing_factor',
  }));
  const factors = issue.insight.evidence.filter(
    (e) => e.sourceType === 'contributing_factor',
  );

  const pending = issue.recommendations.filter((r) => r.status === 'Pending');
  const decided = issue.recommendations.filter((r) => r.status !== 'Pending');
  const decidedNote = (recommendationId: string, status: string) => {
    const entry = auditLog.find(
      (e) =>
        e.action === 'recommendation.decided' &&
        e.entityId === recommendationId,
    );
    if (!entry) return undefined;
    return `${DECISION_LABEL[status] ?? status} by ${firstName(actorName(entry))} · ${formatWhen(now, entry.createdAt, timeZone)}`;
  };

  const recommendationTitles = new Map(
    issue.recommendations.map((r) => [r.id, r.title]),
  );
  const activity = [
    ...auditLog.map((entry) => ({
      id: entry.id,
      actor: actorName(entry),
      text: describeActivity(entry, recommendationTitles),
      at: entry.createdAt,
    })),
    {
      id: 'detected',
      actor: 'OpsLens',
      text: 'detected this',
      at: issue.detectedAt,
    },
  ];

  const impact =
    issue.impactAmount === null
      ? null
      : formatMoney(Number(issue.impactAmount), issue.impactCurrency);

  const facts: KeyFact[] = [
    { label: 'Impact', value: impact ?? 'Not estimated', muted: !impact },
    {
      label: 'Detected',
      value: capitalise(formatWhen(now, issue.detectedAt, timeZone)),
    },
  ];

  const properties = (className: string) => (
    <IssueProperties
      issueId={issue.id}
      status={issue.status}
      owner={issue.assignee}
      members={members}
      currentUserId={currentUserId}
      canEdit={canEdit}
      closedNote={
        closedStep
          ? `${ISSUE_STATUS_LABEL[issue.status]}${closedStep.detail ? ` ${closedStep.detail}` : ''}`
          : null
      }
      className={className}
    />
  );

  const sectionHeading = 'text-(--color-text-primary) [font:var(--font-h2)]';
  const quiet = 'text-(--color-text-tertiary) [font:var(--font-caption)]';
  const body =
    'text-(length:--font-desktop-body-regular-size) leading-(--font-desktop-body-regular-line-height) text-(--color-text-primary)';
  const navArrow =
    'flex size-(--space-8) items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) hover:bg-(--color-surface-elevated) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

  return (
    <>
      <RememberIssue
        organizationId={organizationId}
        issue={{
          id: issue.id,
          title: issue.title,
          severity: issue.severity,
          closed,
        }}
      />
      <div className="grid grid-cols-1 gap-x-(--space-16) gap-y-(--space-9) xl:grid-cols-[minmax(0,1fr)_var(--space-80)]">
        <article
          aria-labelledby="issue-title"
          className="flex max-w-3xl min-w-0 flex-col gap-(--space-9)"
        >
          {/* Header */}
          <header className="flex flex-col gap-(--space-4)">
            <nav
              aria-label="Issue navigation"
              className="flex min-h-(--space-8) items-center gap-(--space-2)"
            >
              <Link
                href="/issues"
                className="inline-flex items-center gap-(--space-1) rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Issues
              </Link>
              {position && (
                <div className="ml-auto flex items-center gap-(--space-1)">
                  <span className={cn(quiet, 'pr-(--space-1)')}>
                    {position.position} of {position.total} open
                  </span>
                  {position.previousId ? (
                    <Link
                      href={`/issues/${position.previousId}`}
                      aria-label="Previous issue"
                      className={navArrow}
                    >
                      <ArrowLeft size={16} aria-hidden="true" />
                    </Link>
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(navArrow, 'opacity-40')}
                    >
                      <ArrowLeft size={16} />
                    </span>
                  )}
                  {position.nextId ? (
                    <Link
                      href={`/issues/${position.nextId}`}
                      aria-label="Next issue"
                      className={navArrow}
                    >
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(navArrow, 'opacity-40')}
                    >
                      <ArrowRight size={16} />
                    </span>
                  )}
                </div>
              )}
            </nav>

            <div className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-2)">
              <div className="flex flex-wrap items-center gap-(--space-1-5) text-(--color-text-secondary) [font:var(--font-caption)]">
                <SeverityBadge
                  severity={issue.severity}
                  variant="inline"
                  withNoun
                />
                {department && <span>· {department}</span>}
                <ConfidenceTag confidence={issue.insight.confidence} />
              </div>
              <IssueAskPanel
                issueId={issue.id}
                organizationName={organization?.name ?? 'Your organization'}
                evidenceFacts={evidenceFacts(signals, issue.id, 0).length}
                questions={issueQuestions({
                  pendingRecommendation: pending[0]?.title ?? null,
                })}
              />
            </div>

            <h1
              id="issue-title"
              className="text-(--color-text-primary) [font:var(--font-h1)] md:[font:var(--font-display)]"
            >
              {issue.title}
            </h1>

            {/* Below xl the properties sit here; from xl, in the rail. */}
            {properties('max-w-md xl:hidden')}

            <KeyFacts facts={facts} />

            <StatusStepper
              status={issue.status}
              steps={steps}
              className="pt-(--space-2)"
            />
            {reopen && (
              <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
                <span className="pr-(--space-2) font-semibold text-(--color-high)">
                  Reopened
                </span>
                {formatWhen(now, reopen.at, timeZone)}
                {reopen.by ? ` · ${firstName(reopen.by)}` : ''} moved it back
                from {ISSUE_STATUS_LABEL[reopen.from]} to{' '}
                {ISSUE_STATUS_LABEL[reopen.status]}. The full history is in
                Activity.
              </p>
            )}
          </header>

          {/* Summary — OpsLens's reading of the evidence below. */}
          <section
            aria-labelledby="summary-heading"
            className="flex flex-col gap-(--space-2)"
          >
            <h2 id="summary-heading" className={sectionHeading}>
              Summary
            </h2>
            <p className={body}>{issue.insight.summary}</p>
            <div className="flex flex-wrap items-center gap-(--space-2)">
              <span className={quiet}>
                Drafted by OpsLens
                {evidenceRows.length === 1
                  ? ' from the evidence row below'
                  : evidenceRows.length > 1
                    ? ` from the ${evidenceRows.length} evidence rows below`
                    : ''}
              </span>
              <ConfidenceTag confidence={issue.insight.confidence} />
            </div>
          </section>

          {/* Evidence — the recorded data, never hidden. */}
          <section
            aria-labelledby="evidence-heading"
            className="flex flex-col gap-(--space-2)"
          >
            <div className="flex flex-wrap items-baseline gap-x-(--space-3)">
              <h2 id="evidence-heading" className={sectionHeading}>
                Evidence
              </h2>
              {evidenceRows.length > 0 && (
                <span className={quiet}>
                  {evidenceRows.length}{' '}
                  {evidenceRows.length === 1 ? 'row' : 'rows'} · each opens the
                  records behind it
                </span>
              )}
            </div>
            {evidenceRows.length > 0 ? (
              <EvidencePanel variant="table" evidence={evidenceRows} />
            ) : (
              <p className={quiet}>
                No evidence rows were recorded for this issue, so treat the
                summary above with care.
              </p>
            )}
          </section>

          {/* Likely cause — inferred, and labelled as such. */}
          <section
            aria-labelledby="cause-heading"
            className="flex flex-col gap-(--space-4)"
          >
            <div className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-1)">
              <h2 id="cause-heading" className={sectionHeading}>
                Likely cause
              </h2>
              {issue.insight.rootCauseNarrative && (
                <span className="flex items-center gap-(--space-2)">
                  <span className={quiet}>Drafted by OpsLens</span>
                  <ConfidenceTag confidence={issue.insight.confidence} />
                </span>
              )}
            </div>
            {issue.insight.rootCauseNarrative ? (
              <>
                <p className={body}>{issue.insight.rootCauseNarrative}</p>
                <CausalChain
                  variant="list"
                  outcome={issue.title}
                  factors={factors.map((e) => ({
                    id: e.id,
                    description: e.description,
                  }))}
                />
                <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
                  A likely explanation drawn from the evidence above, not a
                  proven cause.
                </p>
                <CauseFeedback
                  issueId={issue.id}
                  entries={causeFeedback.flatMap((f) =>
                    isCauseAnswer(f.type)
                      ? [
                          {
                            id: f.id,
                            name: f.user.name ?? 'A teammate',
                            isYou: f.userId === currentUserId,
                            answer: f.type,
                            note: f.comment,
                            when: formatWhen(now, f.createdAt, timeZone),
                          },
                        ]
                      : [],
                  )}
                />
              </>
            ) : (
              <p className="text-(--color-text-tertiary) [font:var(--font-body)]">
                Not established yet. The evidence didn’t clear the bar for
                OpsLens to suggest a likely cause.
              </p>
            )}
          </section>

          {/* Decision — the human call, recorded and never overwritten. */}
          <section
            aria-labelledby="decision-heading"
            className="flex flex-col gap-(--space-4)"
          >
            <h2 id="decision-heading" className={sectionHeading}>
              Decision
            </h2>
            {pending.map((recommendation) => (
              <RecommendationCard
                key={recommendation.id}
                variant="decision"
                recommendation={recommendation}
              />
            ))}
            {decided.map((recommendation) => (
              <RecommendationCard
                key={recommendation.id}
                variant="decision"
                recommendation={recommendation}
                decidedNote={decidedNote(
                  recommendation.id,
                  recommendation.status,
                )}
              />
            ))}
            {issue.recommendations.length === 0 && (
              <p className="text-(--color-text-tertiary) [font:var(--font-body)]">
                No suggested next step yet. OpsLens suggests one once there’s
                enough evidence behind this issue.
              </p>
            )}
          </section>
        </article>

        <aside
          aria-label="Issue properties"
          className="flex min-w-0 flex-col gap-(--space-5) xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:pt-(--space-12)"
        >
          {properties('hidden xl:grid')}
          <div className="flex flex-col gap-(--space-3) xl:border-t xl:border-(--color-border-subtle) xl:pt-(--space-5)">
            <p className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
              Worked out by OpsLens · read-only
            </p>
            <PriorityFacts
              score={issue.priorityScore}
              algorithmVersion={issue.priorityAlgorithmVersion}
              rank={position}
              rows={[
                { label: 'Severity', value: issue.severity },
                {
                  label: 'Confidence',
                  value: CONFIDENCE_LABEL[issue.insight.confidence],
                },
                {
                  label: closed ? 'Was open for' : 'Open for',
                  value: formatOpenFor(
                    issue.detectedAt,
                    closedStep?.at ?? (closed ? issue.updatedAt : now),
                  ),
                },
                { label: 'Impact', value: impact ?? 'Not estimated' },
              ]}
            />
          </div>
        </aside>

        {/* Activity — straight from the audit log. */}
        <section
          aria-labelledby="activity-heading"
          className="flex max-w-3xl min-w-0 flex-col"
        >
          <div className="flex flex-wrap items-baseline gap-x-(--space-2) pb-(--space-2)">
            <h2 id="activity-heading" className={sectionHeading}>
              Activity
            </h2>
            <span className={quiet}>
              From the audit log · every decision is kept with a name and time
            </span>
          </div>
          <ul>
            {activity.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-baseline gap-x-(--space-2) border-t border-(--color-border-subtle) py-(--space-3) [font:var(--font-body)]"
              >
                <span className="font-semibold text-(--color-text-primary)">
                  {item.actor}
                </span>
                <span className="min-w-0 flex-1 text-(--color-text-secondary)">
                  {item.text}
                </span>
                <time
                  dateTime={item.at.toISOString()}
                  className="shrink-0 text-(--color-text-tertiary) [font:var(--font-caption)]"
                >
                  {capitalise(formatWhen(now, item.at, timeZone))}
                </time>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {pending[0] && (
        <MobileDecisionBar
          recommendation={{ id: pending[0].id, title: pending[0].title }}
        />
      )}
    </>
  );
}
