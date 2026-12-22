import Link from 'next/link';

import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { formatMoney } from '@/lib/brief-format';
import { cn } from '@/lib/cn';
import type { BriefIssue } from '@/lib/morning-brief';
import type { ListEnd as ListEndData } from '@/lib/list-end';
import { ListEnd } from '@/components/ui/ListEnd';

type RankedIssuesProps = {
  issues: BriefIssue[];
  openIssueCount: number;
  /** Heading, link and empty text; the defaults are the Morning Brief's. */
  title?: string;
  allHref?: string;
  allLabel?: string;
  emptyText?: string;
  /** The closing line (UX audit m3); the Brief passes one. */
  end?: ListEndData | null;
  className?: string;
};

const LINK_CLASSES =
  'text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

/**
 * The top open issues in priority order (Figma "Ranked issues · numbered").
 * Shows the rank, not the raw priority score — the score is an internal
 * ordering, explained on Issue Detail. Severity sits in its own column from
 * sm up and moves into the meta line on phones.
 */
export function RankedIssues({
  issues,
  openIssueCount,
  title = 'Ranked issues',
  allHref = '/issues',
  allLabel = 'All issues',
  emptyText = 'No open issues.',
  end = null,
  className,
}: RankedIssuesProps) {
  const remaining = openIssueCount - issues.length;

  return (
    <section aria-labelledby="ranked-issues-title" className={className}>
      <div className="flex items-center gap-(--space-2) pb-(--space-2)">
        <h2
          id="ranked-issues-title"
          className="text-(--color-text-primary) [font:var(--font-h3)]"
        >
          {title}
        </h2>
        <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          {openIssueCount} open
        </span>
        <Link href={allHref} className={cn('ml-auto', LINK_CLASSES)}>
          {allLabel} →
        </Link>
      </div>

      {issues.length === 0 ? (
        <p className="border-t border-(--color-border-subtle) py-(--space-4) text-(--color-text-secondary) [font:var(--font-body)]">
          {emptyText}
        </p>
      ) : (
        <ol>
          {issues.map((issue, index) => (
            <li
              key={issue.id}
              className="border-t border-(--color-border-subtle)"
            >
              <Link
                href={`/issues/${issue.id}`}
                className="flex items-center gap-(--space-4) py-(--space-3-5) transition-colors duration-150 hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none focus-visible:ring-inset motion-reduce:transition-none"
              >
                <span
                  aria-hidden="true"
                  className="w-(--space-5) shrink-0 text-(--color-text-tertiary) tabular-nums! [font:var(--font-figure-label)]"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
                  <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
                    {issue.title}
                  </span>
                  <span className="flex min-w-0 items-center gap-(--space-1-5)">
                    <SeverityBadge
                      severity={issue.severity}
                      variant="inline"
                      className="shrink-0 sm:hidden"
                    />
                    {issue.description && (
                      <span className="truncate text-(--color-text-secondary) [font:var(--font-caption)]">
                        <span aria-hidden="true" className="sm:hidden">
                          ·{' '}
                        </span>
                        {issue.description}
                      </span>
                    )}
                  </span>
                </span>
                <SeverityBadge
                  severity={issue.severity}
                  variant="inline"
                  className="hidden w-(--space-24) shrink-0 sm:inline-flex"
                />
                <span className="shrink-0 text-right text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)] sm:w-(--space-28)">
                  {issue.impactAmount === null ? (
                    <span className="text-(--color-text-tertiary)">
                      —<span className="sr-only">No impact estimate</span>
                    </span>
                  ) : (
                    formatMoney(issue.impactAmount, issue.impactCurrency)
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {remaining > 0 && (
        <div className="pt-(--space-3)">
          <Link href={allHref} className={LINK_CLASSES}>
            {remaining} more, lower priority →
          </Link>
        </div>
      )}

      {end && <ListEnd end={end} className="mt-(--space-3)" />}
    </section>
  );
}
