import Link from 'next/link';

import { cn } from '@/lib/cn';
import type { DepartmentCard } from '@/lib/department-data';
import type { Department } from '@/lib/issues-feed';

/**
 * The four department cards across the top of every department view
 * (Figma 234:366). Each shows its part of the Operational Health Score
 * and its open issue count, and links to that department. Scrolls
 * sideways on phones rather than squeezing four cards into one row.
 */
export function DepartmentCards({
  cards,
  current,
  hrefFor,
  className,
}: {
  cards: DepartmentCard[];
  current: Department;
  hrefFor: (department: Department) => string;
  className?: string;
}) {
  return (
    <nav aria-label="Departments" className={className}>
      <ul className="-mx-(--space-4) flex [scrollbar-width:none] gap-(--space-3) overflow-x-auto px-(--space-4) md:mx-0 md:px-0">
        {cards.map((card) => {
          const active = card.department === current;
          return (
            <li
              key={card.department}
              className="relative flex min-w-(--space-44) flex-1"
            >
              <Link
                href={hrefFor(card.department)}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex w-full flex-col gap-(--space-2) rounded-(--radius-lg) border px-(--space-4) py-(--space-3) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
                  active
                    ? 'border-(--color-border-selected) bg-(--color-brand-tint-subtle)'
                    : 'border-(--color-border-subtle) hover:border-(--color-border-strong)',
                )}
              >
                <span className="flex items-center gap-(--space-2)">
                  <span className="text-(--color-text-primary) [font:var(--font-label-md)]">
                    {card.department}
                  </span>
                  <span className="ml-auto text-(--color-text-tertiary) tabular-nums! [font:var(--font-figure-caption)]">
                    {card.openIssues} open
                  </span>
                </span>
                <span className="text-(--color-text-primary) tabular-nums [font:var(--font-h2)]">
                  {card.score ?? (
                    <span className="text-(--color-text-tertiary)">
                      —<span className="sr-only">Not enough data</span>
                    </span>
                  )}
                </span>
                <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                  {card.score === null
                    ? `${card.healthLabel} · not enough data`
                    : card.healthLabel}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
