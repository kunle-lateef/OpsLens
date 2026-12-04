import Link from 'next/link';

import { DepartmentCards } from '@/components/departments/DepartmentCards';
import { DepartmentSummary } from '@/components/departments/DepartmentSummary';
import { MetricList } from '@/components/departments/MetricList';
import { RecentEvents, SideList } from '@/components/departments/SidePanel';
import { RankedIssues } from '@/components/overview/RankedIssues';
import { LinkMenu } from '@/components/ui/LinkMenu';
import { getSession } from '@/lib/auth';
import { formatWhen } from '@/lib/brief-format';
import { db } from '@/lib/db';
import { getDepartmentCards, getDepartmentView } from '@/lib/department-data';
import {
  DEPARTMENT_PERIODS,
  DEPARTMENT_SLUG,
  departmentHref,
  describeWhatChanged,
  parseDepartmentPeriod,
} from '@/lib/departments';
import { issueRowMeta, type Department } from '@/lib/issues-feed';

const DAY_MS = 24 * 60 * 60 * 1000;
const ISSUE_LIMIT = 5;

/**
 * One department's view (Figma "Departments — Logistics", 71:2166): the
 * four department cards, this department's metrics against the previous
 * period, what changed, its open issues, and a side panel. Shared by the
 * four routes under /departments.
 */
export async function DepartmentView({
  department,
  searchParams,
}: {
  department: Department;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  const { organizationId } = session!.user;
  const period = parseDepartmentPeriod((await searchParams).period);
  const now = new Date();

  const [organization, cards, view] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    }),
    getDepartmentCards(organizationId),
    getDepartmentView(organizationId, department, period, now),
  ]);
  const timeZone = organization?.timezone ?? 'UTC';

  const whatChanged = describeWhatChanged(view.metrics, period, view.money);
  const periodStart = new Date(now.getTime() - period * DAY_MS);
  const quiet =
    view.latestRecord !== null && view.latestRecord < periodStart
      ? view.latestRecord
      : null;
  const longerPeriod = DEPARTMENT_PERIODS.find(
    (p) => p > period && now.getTime() - p * DAY_MS <= (quiet?.getTime() ?? 0),
  );
  const slug = DEPARTMENT_SLUG[department];

  return (
    <div className="flex flex-col gap-(--space-6)">
      <DepartmentCards
        cards={cards}
        current={department}
        hrefFor={(d) => departmentHref(d, period)}
      />

      <div className="flex flex-wrap items-center gap-(--space-3)">
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          {department} · last {period} days
        </h1>
        <LinkMenu
          className="ml-auto"
          current={String(period)}
          menuLabel="Period"
          options={DEPARTMENT_PERIODS.map((p) => ({
            key: String(p),
            label: `Last ${p} days`,
            href: departmentHref(department, p),
          }))}
        />
      </div>

      {quiet && (
        <p className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          Nothing new in the last {period} days. The latest{' '}
          {department.toLowerCase()} record is from{' '}
          {formatWhen(now, quiet, timeZone)}.
          {longerPeriod && (
            <Link
              href={departmentHref(department, longerPeriod)}
              scroll={false}
              className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
            >
              Show the last {longerPeriod} days
            </Link>
          )}
        </p>
      )}

      <div className="flex flex-col gap-(--space-10) xl:flex-row xl:items-start xl:gap-(--space-16)">
        <div className="flex min-w-0 flex-1 flex-col gap-(--space-8) xl:max-w-3xl">
          <MetricList
            metrics={view.metrics}
            days={period}
            money={view.money}
            caveat={view.caveat}
          />
          <DepartmentSummary
            whatChanged={whatChanged}
            likelyWhy={view.likelyWhy}
          />
          <RankedIssues
            title="Open issues"
            allHref={`/issues?filter=${slug}`}
            allLabel="View in Issues"
            emptyText={`No open ${department.toLowerCase()} issues.`}
            openIssueCount={view.issues.length}
            issues={view.issues.slice(0, ISSUE_LIMIT).map((issue) => ({
              id: issue.id,
              title: issue.title,
              description: issueRowMeta(issue, timeZone),
              severity: issue.severity,
              impactAmount: issue.impactAmount,
              impactCurrency: issue.impactCurrency,
            }))}
          />
        </div>

        <aside className="flex flex-col gap-(--space-7) xl:w-(--space-80) xl:shrink-0">
          <SideList panel={view.side} />
          <RecentEvents
            department={department}
            events={view.recent}
            timelineHref={`/timeline?period=30d&dept=${slug}`}
            formatTime={(date) => formatWhen(now, date, timeZone)}
          />
        </aside>
      </div>
    </div>
  );
}
