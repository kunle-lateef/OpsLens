import Link from 'next/link';

import { CircleCheck, SearchX } from '@/components/ui/icons';
import { buttonVariants } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IssueList, type IssueListRow } from '@/components/issues/IssueList';
import {
  IssuePreview,
  type IssuePreviewData,
} from '@/components/issues/IssuePreview';
import { recordCountOf } from '@/lib/evidence-records';
import { IssuesToolbar } from '@/components/issues/IssuesToolbar';
import { RoleName } from '@prisma/client';
import { getSession } from '@/lib/auth';
import { hasMinimumRole } from '@/lib/authz';
import { getAssignableMembers } from '@/lib/issue-members';
import { formatMoney } from '@/lib/brief-format';
import { db } from '@/lib/db';
import { formatThrough, newestDataThrough } from '@/lib/data-through';
import { getDataThroughByType } from '@/lib/data-through-data';
import { listEnd } from '@/lib/list-end';
import {
  FEED_ISSUE_SELECT,
  ISSUE_SORT_LABEL,
  QUICK_FILTER_LABEL,
  countByFilter,
  isClosed,
  issueRowMeta,
  issuesHref,
  matchesFilter,
  parseIssuesQuery,
  sortIssues,
  toFeedIssue,
} from '@/lib/issues-feed';

// Issues (Figma "Issues — Split view", 67:884): Open / Closed tabs, quick
// filters and sort, the ranked list, and — from lg up — the selected issue
// in a preview pane where the suggested next step can be decided. On phones
// the list is the page and each row opens the issue's own page. Every
// choice lives in the URL. A closed issue stays reachable under Closed,
// never silently hidden.
export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  const { organizationId, id: userId, roleName } = session!.user;
  const query = parseIssuesQuery(await searchParams);

  const now = new Date();
  const [rawIssues, organization, members, pendingCount, dataThroughByType] =
    await Promise.all([
      db.issue.findMany({
        where: { organizationId },
        select: FEED_ISSUE_SELECT,
      }),
      db.organization.findUnique({
        where: { id: organizationId },
        select: { timezone: true },
      }),
      getAssignableMembers(organizationId),
      db.recommendation.count({
        where: { organizationId, status: 'Pending' },
      }),
      getDataThroughByType(organizationId, now),
    ]);
  const timeZone = organization?.timezone ?? 'UTC';
  const through = newestDataThrough(dataThroughByType);
  const throughText = through ? formatThrough(now, through.at, timeZone) : null;

  const allIssues = rawIssues.map(toFeedIssue);

  const openIssues = allIssues.filter((issue) => !isClosed(issue.status));
  const closedIssues = allIssues.filter((issue) => isClosed(issue.status));
  const inView = query.view === 'open' ? openIssues : closedIssues;
  const filterCounts = countByFilter(inView, userId);
  const listed = sortIssues(
    query.filter
      ? inView.filter((issue) => matchesFilter(issue, query.filter!, userId))
      : inView,
    query.sort,
  );

  // The pane shows the picked issue, or the top of the list when none was
  // picked (or the picked one isn't in this list any more).
  const selectedId =
    listed.find((issue) => issue.id === query.selected)?.id ??
    listed[0]?.id ??
    null;
  const preview = selectedId
    ? await getPreview(selectedId, organizationId)
    : null;

  const rows: IssueListRow[] = listed.map((issue) => ({
    id: issue.id,
    title: issue.title,
    severity: issue.severity,
    meta: issueRowMeta(issue, timeZone),
    impact:
      issue.impactAmount === null
        ? null
        : formatMoney(issue.impactAmount, issue.impactCurrency),
    href: `/issues/${issue.id}`,
    previewHref: issuesHref(query, { selected: issue.id }),
  }));

  return (
    // Bleeds to the edges of <main> (undoing its padding) so the toolbar
    // and list borders run edge to edge; from lg up it fills the height and
    // the list and pane scroll on their own.
    <div className="-m-(--space-6) flex flex-col md:-mx-(--space-12) md:-my-(--space-8) lg:h-[calc(100%+var(--space-16))]">
      <h1 className="px-(--space-6) pt-(--space-6) pb-(--space-2) text-(--color-text-primary) [font:var(--font-h1)] md:sr-only">
        Issues
      </h1>

      <IssuesToolbar
        query={query}
        viewCounts={{ open: openIssues.length, closed: closedIssues.length }}
        filterCounts={filterCounts}
        className="shrink-0"
      />

      {listed.length === 0 ? (
        <div className="p-(--space-6)">
          {query.filter ? (
            <EmptyState
              icon={SearchX}
              title="No issues match this filter"
              description={`Nothing ${query.view === 'open' ? 'open' : 'closed'} under “${QUICK_FILTER_LABEL[query.filter]}” right now.`}
              action={
                <Link
                  href={issuesHref(query, { filter: null })}
                  className={buttonVariants({
                    variant: 'secondary',
                    size: 'sm',
                  })}
                >
                  Clear filter
                </Link>
              }
            />
          ) : query.view === 'open' ? (
            <EmptyState
              icon={CircleCheck}
              // Only "caught up" once there's data to be caught up on
              // (UX audit m3).
              title={throughText ? 'All caught up' : 'No open issues right now'}
              description={
                throughText
                  ? `No open issues. Data through ${throughText}.`
                  : 'As operational data comes in, OpsLens will surface anything that needs your attention here.'
              }
              action={
                <Link
                  href="/data"
                  className={buttonVariants({
                    variant: 'secondary',
                    size: 'sm',
                  })}
                >
                  Upload data
                </Link>
              }
            />
          ) : (
            <EmptyState
              icon={CircleCheck}
              title="Nothing closed yet"
              description="Issues you resolve or dismiss are kept here."
            />
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <IssueList
            heading={
              // A filtered list says so, so it never looks like the whole
              // list (UX audit r4).
              query.filter
                ? `Showing ${listed.length} of ${inView.length} ${query.view} ${inView.length === 1 ? 'issue' : 'issues'} · ${QUICK_FILTER_LABEL[query.filter]}`
                : query.sort === 'priority'
                  ? 'By priority'
                  : `By ${ISSUE_SORT_LABEL[query.sort].toLowerCase()}`
            }
            rows={rows}
            selectedId={selectedId}
            muted={query.view === 'closed'}
            // Only the whole open list gets an end line: a filter or the
            // Closed tab is already a narrowed view (UX audit m3).
            end={
              query.view === 'open' && !query.filter
                ? listEnd({
                    shown: listed.length,
                    open: openIssues.length,
                    pending: pendingCount,
                    through: throughText,
                  })
                : null
            }
            className="w-full shrink-0 lg:w-(--space-96) lg:overflow-y-auto lg:border-r lg:border-(--color-border-subtle)"
          />
          {preview && (
            <div className="hidden min-w-0 flex-1 overflow-y-auto lg:block">
              <IssuePreview
                issue={preview}
                now={now}
                timeZone={timeZone}
                members={members}
                currentUserId={userId}
                canEdit={hasMinimumRole(roleName, RoleName.Analyst)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

async function getPreview(
  issueId: string,
  organizationId: string,
): Promise<IssuePreviewData | null> {
  const issue = await db.issue.findFirst({
    where: { id: issueId, organizationId },
    select: {
      id: true,
      title: true,
      severity: true,
      status: true,
      impactAmount: true,
      impactCurrency: true,
      detectedAt: true,
      assignee: { select: { id: true, name: true } },
      insight: {
        select: {
          type: true,
          summary: true,
          confidence: true,
          evidence: {
            orderBy: { relevanceScore: { sort: 'desc', nulls: 'last' } },
            select: {
              id: true,
              sourceType: true,
              description: true,
              metricValue: true,
              comparisonValue: true,
              period: true,
              recordsChecked: true,
              _count: { select: { records: true } },
            },
          },
        },
      },
      // A pending recommendation first (the decision to make); otherwise
      // the most recent one, shown with the decision already recorded.
      recommendations: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          description: true,
          expectedImpact: true,
          rationale: true,
          confidence: true,
          status: true,
        },
      },
    },
  });
  if (!issue) return null;

  const recommendation =
    issue.recommendations.find((r) => r.status === 'Pending') ??
    issue.recommendations[0] ??
    null;

  return {
    id: issue.id,
    title: issue.title,
    severity: issue.severity,
    status: issue.status,
    impactAmount:
      issue.impactAmount === null ? null : Number(issue.impactAmount),
    impactCurrency: issue.impactCurrency,
    detectedAt: issue.detectedAt,
    assignee: issue.assignee,
    insight: {
      ...issue.insight,
      evidence: issue.insight.evidence.map(
        ({ recordsChecked, _count, ...row }) => ({
          ...row,
          recordCount: recordCountOf({ recordsChecked, _count }),
          supportsCause: row.sourceType === 'contributing_factor',
        }),
      ),
    },
    recommendation,
  };
}
