import Link from 'next/link';

import { cn } from '@/lib/cn';

export type RailReport = {
  /** Null for a week that was skipped because it had no records. */
  id: string | null;
  /** "16–22 Nov" */
  period: string;
};

/**
 * The list of weekly reports beside the memo (Figma 71:3123), newest first
 * and marked "Latest". A column on wide screens, a row that scrolls
 * sideways on narrow ones. A skipped week is listed as plain text, so a gap
 * never looks like a missing or quiet week.
 */
export function ReportRail({
  reports,
  currentId,
  className,
}: {
  reports: RailReport[];
  currentId: string;
  className?: string;
}) {
  const latestId = reports.find((report) => report.id !== null)?.id;
  return (
    <nav aria-label="Weekly reports" className={cn('min-w-0', className)}>
      <p className="mb-(--space-2) text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
        Weekly reports
      </p>
      <ul className="flex gap-(--space-1) overflow-x-auto pb-(--space-1) lg:flex-col lg:overflow-visible lg:pb-0">
        {reports.map((report) => {
          if (report.id === null) {
            return (
              <li
                key={report.period}
                className="flex shrink-0 flex-col px-(--space-3) py-(--space-2) whitespace-nowrap text-(--color-text-tertiary) [font:var(--font-label-md)]"
              >
                {report.period}
                <span className="[font:var(--font-caption)]">
                  No new records
                </span>
              </li>
            );
          }
          const current = report.id === currentId;
          return (
            <li key={report.id} className="relative shrink-0">
              <Link
                href={`/reports/${report.id}`}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex items-baseline justify-between gap-(--space-3) rounded-(--radius-md) px-(--space-3) py-(--space-2) whitespace-nowrap [font:var(--font-label-md)] hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
                  current
                    ? 'bg-(--color-surface-elevated) text-(--color-text-primary)'
                    : 'text-(--color-text-secondary)',
                )}
              >
                <span>{report.period}</span>
                {report.id === latestId && (
                  <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                    Latest
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
