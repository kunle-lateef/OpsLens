import Link from 'next/link';
import type { ReactNode } from 'react';

import { Check } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

type FilterChipProps = {
  href: string;
  active: boolean;
  /** Shown after the label in mono, e.g. how many items match. */
  count?: number;
  /** What a screen reader hears after the label when it's on. */
  activeText?: string;
  children: ReactNode;
  className?: string;
};

/**
 * A rounded filter link (Issues quick filters, Timeline departments). The
 * choice lives in the URL; the active chip carries aria-current. The one
 * that's on is solid with a tick, so it never reads as a tag with a count
 * (UX audit r4).
 */
export function FilterChip({
  href,
  active,
  count,
  activeText = 'filter on',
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
          ? 'border-(--color-brand-solid) bg-(--color-brand-solid) text-white hover:bg-(--color-brand-solid-hover)'
          : 'border-(--color-border-control) text-(--color-text-secondary) hover:text-(--color-text-primary)',
        className,
      )}
    >
      {active && (
        <Check size={14} aria-hidden="true" className="-ml-(--space-1)" />
      )}
      {children}
      {active && <span className="sr-only">, {activeText}</span>}
      {count !== undefined && (
        <span
          className={cn(
            'tabular-nums! [font:var(--font-figure-caption)]',
            active ? 'text-white/80' : 'text-(--color-text-tertiary)',
          )}
        >
          {count}
        </span>
      )}
    </Link>
  );
}
