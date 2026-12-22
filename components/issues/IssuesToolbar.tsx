import Link from 'next/link';

import { FilterChip } from '@/components/ui/FilterChip';
import { LinkMenu } from '@/components/ui/LinkMenu';
import { cn } from '@/lib/cn';
import {
  ISSUE_SORTS,
  ISSUE_SORT_LABEL,
  QUICK_FILTERS,
  QUICK_FILTER_LABEL,
  issuesHref,
  type IssueView,
  type IssuesQuery,
  type QuickFilter,
} from '@/lib/issues-feed';

type IssuesToolbarProps = {
  query: IssuesQuery;
  viewCounts: Record<IssueView, number>;
  filterCounts: Record<QuickFilter, number>;
  className?: string;
};

const VIEW_LABEL: Record<IssueView, string> = {
  open: 'Open',
  closed: 'Closed',
};

/**
 * Issues toolbar (Figma 201:1222): Open / Closed tabs with the sort on the
 * right, then one row of quick filters. Everything is a link, so the
 * choices live in the URL and work without JavaScript. Selecting the active
 * filter again clears it. Filters with nothing to show are hidden, except
 * the active one. The row is labelled "Filter" and offers "Clear filter"
 * while one is on (UX audit r4).
 */
export function IssuesToolbar({
  query,
  viewCounts,
  filterCounts,
  className,
}: IssuesToolbarProps) {
  const visibleFilters = QUICK_FILTERS.filter(
    (filter) => filterCounts[filter] > 0 || filter === query.filter,
  );
  const sortOptions = ISSUE_SORTS.map((sort) => ({
    key: sort,
    label: ISSUE_SORT_LABEL[sort],
    href: issuesHref(query, { sort }),
  }));

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-end gap-(--space-5) border-b border-(--color-border-subtle) px-(--space-6) pt-(--space-3)">
        <nav aria-label="Issue views" className="flex gap-(--space-5)">
          {(['open', 'closed'] as const).map((view) => {
            const isActive = query.view === view;
            return (
              <Link
                key={view}
                href={issuesHref(query, { view, filter: null })}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  '-mb-px flex items-center gap-(--space-2) border-b-2 pb-(--space-3) [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
                  isActive
                    ? 'border-(--color-border-selected) text-(--color-text-primary)'
                    : 'border-transparent text-(--color-text-secondary) hover:text-(--color-text-primary)',
                )}
              >
                {VIEW_LABEL[view]}
                <span className="text-(--color-text-tertiary) tabular-nums! [font:var(--font-figure-caption)]">
                  {viewCounts[view]}
                </span>
              </Link>
            );
          })}
        </nav>
        <LinkMenu
          prefix="Sort"
          current={query.sort}
          options={sortOptions}
          menuLabel="Sort issues"
          className="mb-(--space-2) ml-auto"
        />
      </div>

      {visibleFilters.length > 0 && (
        <nav
          aria-label="Quick filters"
          className="flex [scrollbar-width:none] items-center gap-(--space-2) overflow-x-auto border-b border-(--color-border-subtle) px-(--space-6) py-(--space-3)"
        >
          <span
            aria-hidden="true"
            className="shrink-0 pr-(--space-1) text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]"
          >
            Filter
          </span>
          {visibleFilters.map((filter) => {
            const isActive = query.filter === filter;
            return (
              <FilterChip
                key={filter}
                href={issuesHref(query, { filter: isActive ? null : filter })}
                active={isActive}
                count={filterCounts[filter]}
              >
                {QUICK_FILTER_LABEL[filter]}
              </FilterChip>
            );
          })}
          {query.filter && (
            <Link
              href={issuesHref(query, { filter: null })}
              scroll={false}
              className="shrink-0 rounded-(--radius-sm) px-(--space-1) whitespace-nowrap text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
            >
              Clear filter
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
