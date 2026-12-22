import Link from 'next/link';

import { Database } from '@/components/ui/icons';
import { buttonVariants } from '@/components/ui/Button';
import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { EmptyState } from '@/components/ui/EmptyState';
import { BriefRecommendation } from '@/components/overview/BriefRecommendation';
import { HealthPanel } from '@/components/overview/HealthPanel';
import { KeyFigures } from '@/components/overview/KeyFigures';
import { RankedIssues } from '@/components/overview/RankedIssues';
import { SetupChecklist } from '@/components/overview/SetupChecklist';
import { track } from '@/lib/analytics';
import { getSession } from '@/lib/auth';
import { formatBriefDate, formatDetected } from '@/lib/brief-format';
import { currentWindow, parseWeekParam } from '@/lib/brief-window';
import { cn } from '@/lib/cn';
import { db } from '@/lib/db';
import { formatThrough, newestDataThrough } from '@/lib/data-through';
import { getDataThroughByType } from '@/lib/data-through-data';
import { listEnd } from '@/lib/list-end';
import { getMorningBriefData } from '@/lib/morning-brief';
import { hasMinimumRole } from '@/lib/authz';
import { isAdmin } from '@/lib/settings';
import { getSetupChecklist } from '@/lib/setup-checklist-data';
import { RoleName } from '@prisma/client';

// The Morning Brief (Figma "Morning Brief — Desktop", 66:415): a written
// lead with three counted figures, the one recommendation to decide on, the
// ranked issues, and the health score in the margin. Server-rendered per
// architecture.md's Rendering Rules. The page title lives in the top bar,
// so the lead's headline is this page's h1.
export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string | string[] }>;
}) {
  const session = await getSession();
  const organizationId = session!.user.organizationId;

  const { roleName } = session!.user;
  const [{ week }, organization, setupChecklist] = await Promise.all([
    searchParams,
    db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true, isSample: true },
    }),
    // Shared with the layout's sidebar item in this request (cache()).
    getSetupChecklist(
      organizationId,
      hasMinimumRole(roleName, RoleName.Analyst),
      isAdmin(roleName),
    ),
  ]);
  const setup = organization?.isSample ? null : setupChecklist;
  const timeZone = organization?.timezone ?? 'UTC';
  const now = new Date();
  // ?week=YYYY-MM-DD shows an earlier 7 days (the "last week with
  // deliveries" link); anything invalid falls back to the current window.
  const window =
    parseWeekParam(
      typeof week === 'string' ? week : undefined,
      now,
      timeZone,
    ) ?? currentWindow(now, timeZone);
  const [brief, dataThroughByType] = await Promise.all([
    getMorningBriefData(organizationId, { window, timeZone }),
    getDataThroughByType(organizationId, now),
  ]);
  const through = newestDataThrough(dataThroughByType);
  const hasAnyData = Object.values(brief.healthScore.components).some(
    (component) => component.score !== null,
  );

  track('morning_brief_viewed', { organizationId });

  const { lead } = brief;

  return (
    <div className="flex flex-col gap-(--space-10) xl:flex-row xl:items-start xl:gap-(--space-16)">
      <div className="flex max-w-3xl min-w-0 flex-1 flex-col gap-(--space-7)">
        {/* The setup checklist (UX audit d3) leads until every step is done
            or it's hidden; on phones it sits above the waiting decision. */}
        {setup && (
          <div className="max-md:-order-2">
            <SetupChecklist organizationId={organizationId} steps={setup} />
          </div>
        )}

        {/* First run: no area of the score has any data, which is the
            signal this is a new, empty organization. The checklist (or,
            once hidden, one card) says where to start; the lead, figures,
            decision and issue list stay back rather than showing a page of
            quiet zeros. (A partial score is explained in the health panel.) */}
        {!hasAnyData && !setup && (
          <EmptyState
            icon={Database}
            title="Get your first Health Score"
            description="Upload a CSV of your orders, deliveries, invoices, or complaints and OpsLens will start surfacing what needs your attention here."
            action={
              <Link href="/data" className={buttonVariants({ size: 'sm' })}>
                Upload data
              </Link>
            }
          />
        )}

        {hasAnyData && (
          <>
            <section
              aria-labelledby="brief-headline"
              className="flex flex-col gap-(--space-3-5)"
            >
              {/* Phones already show the date in the top bar (UX audit m1). */}
              <p className="text-(--color-text-tertiary) [font:var(--font-mono-caption)] max-md:hidden">
                {formatBriefDate(now, timeZone)}
              </p>
              <h1
                id="brief-headline"
                className="text-(--color-text-primary) [font:var(--font-h1)]"
              >
                {lead ? lead.title : 'No open issues this morning.'}
              </h1>
              <KeyFigures
                figures={brief.keyFigures}
                now={now}
                timeZone={timeZone}
              />
              {lead && (
                <>
                  <p className="text-(length:--font-desktop-body-regular-size) leading-(--font-desktop-body-regular-line-height) text-(--color-text-secondary)">
                    {lead.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-(--space-2-5) text-(--color-text-tertiary) [font:var(--font-caption)]">
                    <span>
                      Drafted by OpsLens ·{' '}
                      {formatDetected(now, lead.detectedAt, timeZone)}
                    </span>
                    <ConfidenceTag confidence={lead.confidence} />
                    <Link
                      href={`/issues/${lead.issueId}`}
                      className="text-(--color-brand-accent) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
                    >
                      See the evidence →
                    </Link>
                  </div>
                </>
              )}
            </section>

            {/* A suggestion waiting on someone opens the phone Brief, above the
                headline; wider screens keep the reading order. */}
            <BriefRecommendation
              recommendation={brief.topRecommendation}
              pendingCount={brief.pendingDecisionCount}
              className={cn(brief.topRecommendation && 'max-md:-order-1')}
            />

            <hr className="border-(--color-border-subtle)" />

            <RankedIssues
              issues={brief.rankedIssues}
              openIssueCount={brief.openIssueCount}
              end={listEnd({
                shown: brief.rankedIssues.length,
                open: brief.openIssueCount,
                pending: brief.pendingDecisionCount,
                through: through
                  ? formatThrough(now, through.at, timeZone)
                  : null,
              })}
            />
          </>
        )}
      </div>

      <HealthPanel
        healthScore={brief.healthScore}
        history={brief.healthHistory}
        now={now}
        timeZone={timeZone}
        className="w-full shrink-0 xl:w-(--space-80)"
      />
    </div>
  );
}
