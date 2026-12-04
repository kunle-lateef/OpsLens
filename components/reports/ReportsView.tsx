import { RoleName } from '@prisma/client';
import { notFound } from 'next/navigation';

import { GenerateReportButton } from '@/components/reports/GenerateReportButton';
import { LegacyReport } from '@/components/reports/LegacyReport';
import { ReportMemo, type CitedIssue } from '@/components/reports/ReportMemo';
import { ReportRail } from '@/components/reports/ReportRail';
import { EmptyState } from '@/components/ui/EmptyState';
import { FileText } from '@/components/ui/icons';
import { hasMinimumRole } from '@/lib/authz';
import { db } from '@/lib/db';
import {
  formatReportPeriod,
  formatWritten,
  memoIssueIds,
  parseReportContent,
} from '@/lib/reports';

const RAIL_LIMIT = 12;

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
      select: { id: true, periodStart: true, periodEnd: true },
    }),
    db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    }),
  ]);
  const timeZone = organization?.timezone ?? 'UTC';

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
          action={canGenerate ? <GenerateReportButton /> : undefined}
        />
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
  const kicker = `${period} · Written ${formatWritten(report.createdAt, timeZone)}`;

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
  const rail = reports.map((r) => ({
    id: r.id,
    period: formatReportPeriod(r.periodStart, r.periodEnd, timeZone),
  }));
  if (!rail.some((r) => r.id === report.id)) {
    rail.push({ id: report.id, period });
  }

  return (
    <div className="flex flex-col gap-(--space-6) lg:flex-row lg:items-start lg:gap-(--space-10)">
      <div className="flex flex-col gap-(--space-4) lg:sticky lg:top-(--space-6) lg:w-(--space-48) lg:shrink-0">
        <ReportRail reports={rail} currentId={report.id} />
        {canGenerate && <GenerateReportButton variant="quiet" />}
      </div>

      <div className="min-w-0 flex-1 xl:max-w-3xl">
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
