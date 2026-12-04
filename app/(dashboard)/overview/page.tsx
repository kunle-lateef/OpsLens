import Link from 'next/link';

import { Database } from '@/components/ui/icons';
import { buttonVariants } from '@/components/ui/Button';
import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { EmptyState } from '@/components/ui/EmptyState';
import { BriefRecommendation } from '@/components/overview/BriefRecommendation';
import { HealthPanel } from '@/components/overview/HealthPanel';
import { KeyFigures } from '@/components/overview/KeyFigures';
import { RankedIssues } from '@/components/overview/RankedIssues';
import { track } from '@/lib/analytics';
import { getSession } from '@/lib/auth';
import { formatBriefDate, formatDetected } from '@/lib/brief-format';
import { db } from '@/lib/db';
import { getMorningBriefData } from '@/lib/morning-brief';

// The Morning Brief (Figma "Morning Brief — Desktop", 66:415): a written
// lead with three counted figures, the one recommendation to decide on, the
// ranked issues, and the health score in the margin. Server-rendered per
// architecture.md's Rendering Rules. The page title lives in the top bar,
// so the lead's headline is this page's h1.
export default async function OverviewPage() {
  const session = await getSession();
  const organizationId = session!.user.organizationId;

  const [brief, organization] = await Promise.all([
    getMorningBriefData(organizationId),
    db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    }),
  ]);
  const timeZone = organization?.timezone ?? 'UTC';
  const now = new Date();

  track('morning_brief_viewed', { organizationId });

  const { lead } = brief;

  return (
    <div className="flex flex-col gap-(--space-10) xl:flex-row xl:items-start xl:gap-(--space-16)">
      <div className="flex max-w-3xl min-w-0 flex-1 flex-col gap-(--space-7)">
        {/* First run: no score means not enough real data yet, which is the
            signal this is a new, empty organization. Say where to start
            rather than showing a page of quiet zeros. */}
        {brief.healthScore.overall === null && (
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

        <section
          aria-labelledby="brief-headline"
          className="flex flex-col gap-(--space-3-5)"
        >
          <p className="text-(--color-text-tertiary) [font:var(--font-mono-caption)]">
            {formatBriefDate(now, timeZone)}
          </p>
          <h1
            id="brief-headline"
            className="text-(--color-text-primary) [font:var(--font-h1)]"
          >
            {lead ? lead.title : 'No open issues this morning.'}
          </h1>
          <KeyFigures figures={brief.keyFigures} />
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

        <BriefRecommendation recommendation={brief.topRecommendation} />

        <hr className="border-(--color-border-subtle)" />

        <RankedIssues
          issues={brief.rankedIssues}
          openIssueCount={brief.openIssueCount}
        />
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
