import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

type FilterChipProps = {
  href: string;
  active: boolean;
  /** Shown after the label in mono, e.g. how many items match. */
  count?: number;
  children: ReactNode;
  className?: string;
};

/**
 * A rounded filter link (Issues quick filters, Timeline departments). The
 * choice lives in the URL; the active chip carries aria-current.
 */
export function FilterChip({
  href,
  active,
  count,
  children,
  className,
}: FilterChipProps) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex h-(--space-8) shrink-0 items-center gap-(--space-2) rounded-(--radius-full) border px-(--space-3) whitespace-nowrap [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
        active
          ? 'border-(--color-border-selected) bg-(--color-brand-tint-medium) text-(--color-text-primary)'
          : 'border-(--color-border-control) text-(--color-text-secondary) hover:text-(--color-text-primary)',
        className,
      )}
    >
      {children}
      {count !== undefined && (
        <span className="text-(--color-text-tertiary) tabular-nums [font:var(--font-mono-caption)]">
          {count}
        </span>
      )}
    </Link>
  );
}
