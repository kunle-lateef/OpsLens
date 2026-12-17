import Link from 'next/link';

import { DepartmentCards } from '@/components/departments/DepartmentCards';
import { DepartmentSummary } from '@/components/departments/DepartmentSummary';
import { MetricList } from '@/components/departments/MetricList';
import { RecentEvents, SideList } from '@/components/departments/SidePanel';
import { RankedIssues } from '@/components/overview/RankedIssues';
import { LinkMenu } from '@/components/ui/LinkMenu';
import { getSession } from '@/lib/auth';
import { formatWhen } from '@/lib/brief-format';
import { parseWeekParam, weekEndingOn, weekParam } from '@/lib/brief-window';
import type { DataTypeKey } from '@/lib/data-sources';
import { getDataThroughByType } from '@/lib/data-through-data';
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

/** Which kind of record dates each department (lib/data-through.ts). */
const DEPARTMENT_RECORDS: Record<Department, DataTypeKey> = {
  Logistics: 'deliveries',
  Finance: 'invoices',
  Inventory: 'inventory',
  Customer: 'complaints',
};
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
  const params = await searchParams;
  const period = parseDepartmentPeriod(params.period);
  const now = new Date();

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { timezone: true },
  });
  const timeZone = organization?.timezone ?? 'UTC';

  // ?through=YYYY-MM-DD ends the period on that day instead of now, so a
  // department whose data stopped a while ago can still be read.
  const throughParam = Array.isArray(params.through)
    ? params.through[0]
    : params.through;
  const throughWindow = parseWeekParam(throughParam, now, timeZone);
  const end = throughWindow?.end ?? now;

  const [cards, view, throughByType] = await Promise.all([
    getDepartmentCards(organizationId),
    getDepartmentView(organizationId, department, period, end),
    getDataThroughByType(organizationId, now),
  ]);

  const whatChanged = describeWhatChanged(view.metrics, period, view.money);
  const periodStart = new Date(end.getTime() - period * DAY_MS);
  const dataThrough = throughByType[DEPARTMENT_RECORDS[department]] ?? null;
  const quiet =
    !throughWindow && dataThrough !== null && dataThrough < periodStart
      ? dataThrough
      : null;
  const throughHref = (date: Date) => {
    const base = departmentHref(department, period);
    const param = `through=${weekParam(weekEndingOn(date, timeZone), timeZone)}`;
    return `${base}${base.includes('?') ? '&' : '?'}${param}`;
  };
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
          {department} ·{' '}
          {throughWindow
            ? `${period} days to ${formatWhen(now, new Date(end.getTime() - 1), timeZone)}`
            : `last ${period} days`}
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

      {throughWindow && (
        <p className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          Showing the {period} days up to the newest {department.toLowerCase()}{' '}
          records. Open issues are as of today.
          <Link
            href={departmentHref(department, period)}
            scroll={false}
            className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            Back to the last {period} days
          </Link>
        </p>
      )}

      {quiet && (
        <p className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          Nothing new in the last {period} days. {department} data runs through{' '}
          {formatWhen(now, quiet, timeZone)}.
          <Link
            href={throughHref(quiet)}
            scroll={false}
            className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            Show {period} days to {formatWhen(now, quiet, timeZone)}
          </Link>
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
