'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { IssueSeverity } from '@prisma/client';

import { SeverityBadge } from '@/components/ui/SeverityBadge';
import { cn } from '@/lib/cn';
import type { ListEnd as ListEndData } from '@/lib/list-end';
import { ListEnd } from '@/components/ui/ListEnd';

export type IssueListRow = {
  id: string;
  title: string;
  severity: IssueSeverity;
  meta: string;
  impact: string | null;
  /** The issue's own page — where a tap goes on phones. */
  href: string;
  /** This list with the issue open in the preview pane. */
  previewHref: string;
};

type IssueListProps = {
  heading: string;
  rows: IssueListRow[];
  selectedId: string | null;
  muted?: boolean;
  /** The closing line (UX audit m3). */
  end?: ListEndData | null;
  className?: string;
};

// Matches the lg breakpoint where the preview pane appears.
const SPLIT_VIEW_QUERY = '(min-width: 64rem)';

/**
 * The ranked issue list (Figma 67:1080). Each row links to the issue's own
 * page, so phones, new tabs and no-JavaScript all work. From lg up, where
 * the preview pane sits beside the list, a plain click opens the issue in
 * the pane instead.
 */
export function IssueList({
  heading,
  rows,
  selectedId,
  muted = false,
  end = null,
  className,
}: IssueListProps) {
  const router = useRouter();

  function handleClick(
    event: React.MouseEvent<HTMLAnchorElement>,
    row: IssueListRow,
  ) {
    const isPlainClick =
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey;
    if (!isPlainClick || !window.matchMedia(SPLIT_VIEW_QUERY).matches) return;
    event.preventDefault();
    router.push(row.previewHref, { scroll: false });
  }

  return (
    <section aria-labelledby="issue-list-heading" className={className}>
      <h2
        id="issue-list-heading"
        className="px-(--space-5) pt-(--space-4) pb-(--space-2) text-(--color-text-secondary) [font:var(--font-label-md)]"
      >
        {heading}
      </h2>
      <ol>
        {rows.map((row, index) => {
          const isSelected = row.id === selectedId;
          return (
            <li
              key={row.id}
              className="border-b border-(--color-border-subtle)"
            >
              <Link
                href={row.href}
                onClick={(event) => handleClick(event, row)}
                aria-current={isSelected ? 'true' : undefined}
                className={cn(
                  'flex items-center gap-(--space-3) border-l-2 py-(--space-3) pr-(--space-5) pl-(--space-4) transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none focus-visible:ring-inset motion-reduce:transition-none',
                  // The selected state only means something beside the pane.
                  isSelected
                    ? 'border-transparent hover:bg-(--color-surface-elevated) lg:border-(--color-border-selected) lg:bg-(--color-brand-tint-subtle) lg:hover:bg-(--color-brand-tint-subtle)'
                    : 'border-transparent hover:bg-(--color-surface-elevated)',
                  muted && 'opacity-70',
                )}
              >
                <span
                  aria-hidden="true"
                  className="w-(--space-4) shrink-0 text-(--color-text-tertiary) tabular-nums! [font:var(--font-figure-caption)]"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <SeverityBadge
                  severity={row.severity}
                  variant="icon"
                  className="shrink-0"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-(--space-1)">
                  <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
                    {row.title}
                  </span>
                  <span className="truncate text-(--color-text-tertiary) [font:var(--font-caption)]">
                    {row.meta}
                  </span>
                </span>
                <span className="shrink-0 text-right text-(--color-text-secondary) tabular-nums! [font:var(--font-figure-caption)]">
                  {row.impact ?? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No impact estimate</span>
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {end && (
        <ListEnd
          end={end}
          className="border-t-0 px-(--space-5) pb-(--space-6)"
        />
      )}
    </section>
  );
}
