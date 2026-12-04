import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

export type KeyFact = {
  label: string;
  value: ReactNode;
  /** Quieter text for an absent value ("Unassigned", "Not estimated"). */
  muted?: boolean;
  /** A small control beside the value, e.g. the status "Change" menu. */
  action?: ReactNode;
};

// Static class names per breakpoint, so Tailwind can see them.
const FOUR_UP = {
  md: { grid: 'md:grid-cols-4', top: 'md:border-t-0', left: 'md:border-l' },
  xl: { grid: 'xl:grid-cols-4', top: 'xl:border-t-0', left: 'xl:border-l' },
} as const;

/**
 * The bordered strip of an issue's key facts (Figma 291:378): two across,
 * four across from `fourUpFrom`. Shared by the Issues preview pane and
 * Issue Detail.
 */
export function KeyFacts({
  facts,
  fourUpFrom = 'xl',
  className,
}: {
  facts: KeyFact[];
  fourUpFrom?: 'md' | 'xl';
  className?: string;
}) {
  const wide = FOUR_UP[fourUpFrom];
  return (
    <dl
      className={cn(
        'grid grid-cols-2 overflow-hidden rounded-(--radius-lg) border border-(--color-border-subtle)',
        wide.grid,
        className,
      )}
    >
      {facts.map((fact, index) => (
        <div
          key={fact.label}
          className={cn(
            'flex min-w-0 flex-col gap-(--space-1) px-(--space-4) py-(--space-3)',
            index % 2 === 1 && 'border-l border-(--color-border-subtle)',
            index >= 2 &&
              cn('border-t border-(--color-border-subtle)', wide.top),
            index === 2 && wide.left,
          )}
        >
          <dt className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
            {fact.label}
          </dt>
          <dd className="flex flex-wrap items-baseline gap-x-(--space-2)">
            <span
              className={cn(
                '[font:var(--font-h3)]',
                fact.muted
                  ? 'text-(--color-text-tertiary)'
                  : 'text-(--color-text-primary)',
              )}
            >
              {fact.value}
            </span>
            {fact.action}
          </dd>
        </div>
      ))}
    </dl>
  );
}
