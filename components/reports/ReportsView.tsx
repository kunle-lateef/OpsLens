import { RoleName } from '@prisma/client';
import { notFound } from 'next/navigation';

import { GenerateReportButton } from '@/components/reports/GenerateReportButton';
import { LegacyReport } from '@/components/reports/LegacyReport';
import { ReportMemo, type CitedIssue } from '@/components/reports/ReportMemo';
import { ReportRail, type RailReport } from '@/components/reports/ReportRail';
import { EmptyState } from '@/components/ui/EmptyState';
import { FileText } from '@/components/ui/icons';
import { hasMinimumRole } from '@/lib/authz';
import { db } from '@/lib/db';
import {
  formatWindowRange,
  parseWeekParam,
  weekEndingOn,
  weekParam,
} from '@/lib/brief-window';
import { newestDataThrough } from '@/lib/data-through';
import { getDataThroughByType } from '@/lib/data-through-data';
import {
  formatDay,
  formatReportPeriod,
  formatWritten,
  memoIssueIds,
  parseReportContent,
} from '@/lib/reports';
import { nextReport, skippedWeeks } from '@/lib/weekly-report-schedule';

const RAIL_LIMIT = 12;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * When the last 7 days have no records, the last week that has some —
 * the week ending on the newest record's day — for Generate to offer
 * instead (UX audit item 4). Null when the last 7 days have records, or
 * when there's no finished earlier week to offer.
 */
async function earlierWeekToOffer(
  organizationId: string,
  now: Date,
  timeZone: string,
): Promise<{ param: string; label: string } | null> {
  const recent = await db.operationalEvent.count({
    where: {
      organizationId,
      timestamp: { gte: new Date(now.getTime() - WEEK_MS), lt: now },
    },
  });
  if (recent > 0) return null;
  const through = newestDataThrough(
    await getDataThroughByType(organizationId, now),
  );
  if (!through) return null;
  const param = weekParam(weekEndingOn(through.at, timeZone), timeZone);
  const window = parseWeekParam(param, now, timeZone);
  return window ? { param, label: formatWindowRange(window, timeZone) } : null;
}

/**
 * Reports (Figma "Reports — Weekly memo", 71:3123): the rail of weekly
 * reports and one report in full. With no reportId it shows the latest.
 * Every query is scoped to the organization, including the issues a memo
 * cites, so a stored id can never reveal another organization's issue.
 */
export async function ReportsView({
  organizationId,
  roleName,
  reportId,
}: {
  organizationId: string;
  roleName: RoleName;
  reportId?: string;
}) {
  const canGenerate = hasMinimumRole(roleName, RoleName.Analyst);

  const [reports, organization] = await Promise.all([
    db.report.findMany({
      where: { organizationId, type: 'Weekly' },
      orderBy: { createdAt: 'desc' },
      take: RAIL_LIMIT,
      select: {
        id: true,
        periodStart: true,
        periodEnd: true,
        createdAt: true,
      },
    }),
    db.organization.findUnique({
      where: { id: organizationId },
      select: {
        timezone: true,
        weeklyReportEnabled: true,
        weeklyReportThrough: true,
      },
    }),
  ]);
  const now = new Date();
  const timeZone = organization?.timezone ?? 'UTC';
  const handledThrough = organization?.weeklyReportThrough ?? null;
  const [earlierWeek, skipped] = await Promise.all([
    canGenerate ? earlierWeekToOffer(organizationId, now, timeZone) : null,
    skippedWeeks(
      organizationId,
      timeZone,
      handledThrough,
      reports.map((r) => ({ start: r.periodStart, end: r.periodEnd })),
      RAIL_LIMIT,
    ),
  ]);
  const upcoming = organization?.weeklyReportEnabled
    ? nextReport(now, timeZone, handledThrough)
    : null;
  const next = upcoming && {
    on: formatDay(upcoming.on, timeZone),
    period: formatReportPeriod(
      upcoming.week.start,
      upcoming.week.end,
      timeZone,
    ),
  };

  if (!reportId && reports.length === 0) {
    return (
      <div className="flex max-w-3xl flex-col gap-(--space-6)">
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          Reports
        </h1>
        <EmptyState
          icon={FileText}
          title="No weekly reports yet"
          description="A weekly report sums up what went wrong, what went well and what to decide next, with each line linked to its issue."
          action={
            canGenerate ? (
              <GenerateReportButton earlierWeek={earlierWeek ?? undefined} />
            ) : undefined
          }
        />
        <NextReport next={next} />
      </div>
    );
  }

  const report = await db.report.findFirst({
    where: {
      organizationId,
      ...(reportId ? { id: reportId } : { type: 'Weekly' }),
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!report) notFound();

  const content = parseReportContent(report.content);
  const period = formatReportPeriod(
    report.periodStart,
    report.periodEnd,
    timeZone,
  );
  const kicker = `${period} · Written ${report.userId ? '' : 'automatically '}${formatWritten(report.createdAt, timeZone)}`;

  // A report written for a week with no records can only describe open
  // issues; say so rather than let it read like a quiet week.
  const recordsInPeriod = await db.operationalEvent.count({
    where: {
      organizationId,
      timestamp: { gte: report.periodStart, lt: report.periodEnd },
    },
  });

  const cited = content?.kind === 'memo' ? memoIssueIds(content.memo) : [];
  const issueRows =
    cited.length > 0
      ? await db.issue.findMany({
          where: { organizationId, id: { in: cited } },
          select: {
            id: true,
            title: true,
            status: true,
            insight: { select: { confidence: true } },
          },
        })
      : [];
  const issues = new Map<string, CitedIssue>(
    issueRows.map((row) => [
      row.id,
      {
        id: row.id,
        title: row.title,
        status: row.status,
        confidence: row.insight.confidence,
      },
    ]),
  );

  // A report opened from an old link may be older than the rail's window;
  // keep it in the list so the reader can see where they are.
  const rail: RailReport[] = [
    ...reports.map((r) => ({
      id: r.id,
      period: formatReportPeriod(r.periodStart, r.periodEnd, timeZone),
      at: r.createdAt,
    })),
    ...skipped.map((week) => ({
      id: null,
      period: formatReportPeriod(week.start, week.end, timeZone),
      at: week.end,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, RAIL_LIMIT)
    .map(({ id, period: label }) => ({ id, period: label }));
  if (!rail.some((r) => r.id === report.id)) {
    rail.push({ id: report.id, period });
  }

  return (
    <div className="flex flex-col gap-(--space-6) lg:flex-row lg:items-start lg:gap-(--space-10)">
      <div className="flex flex-col gap-(--space-4) lg:sticky lg:top-(--space-6) lg:w-(--space-48) lg:shrink-0">
        <ReportRail reports={rail} currentId={report.id} />
        <NextReport next={next} />
        {canGenerate && (
          <GenerateReportButton
            variant="quiet"
            earlierWeek={earlierWeek ?? undefined}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-(--space-6) xl:max-w-3xl">
        {recordsInPeriod === 0 && (
          <p
            role="note"
            className="rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]"
          >
            <span className="text-(--color-high)">
              No records fell in {period}.
            </span>{' '}
            This report could only describe issues that were open at the time,
            so it says nothing about how that week actually went.
          </p>
        )}
        {content?.kind === 'memo' && (
          <ReportMemo
            memo={content.memo}
            issues={issues}
            kicker={kicker}
            period={period}
          />
        )}
        {content?.kind === 'legacy' && (
          <LegacyReport content={content.legacy} kicker={kicker} />
        )}
        {!content && (
          <EmptyState
            icon={FileText}
            title="This report can’t be shown"
            description="Its contents don’t match a format OpsLens can read. Generate a new report to see this week."
          />
        )}
      </div>
    </div>
  );
}

function NextReport({ next }: { next: { on: string; period: string } | null }) {
  return (
    <p className="text-(--color-text-tertiary) [font:var(--font-caption)] lg:px-(--space-3)">
      {next
        ? `Next report: ${next.on}, for ${next.period}, if that week has records.`
        : 'Automatic weekly reports are off.'}
    </p>
  );
}
