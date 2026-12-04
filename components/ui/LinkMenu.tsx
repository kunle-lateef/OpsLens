'use client';

import Link from 'next/link';

import { ArrowDown } from '@/components/ui/icons';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/Popover';
import { cn } from '@/lib/cn';

export type LinkMenuOption = {
  key: string;
  label: string;
  /** Built on the server so the page's other choices are kept. */
  href: string;
};

type LinkMenuProps = {
  /** Quiet text before the current choice, e.g. "Sort". */
  prefix?: string;
  current: string;
  options: LinkMenuOption[];
  /** Names the menu for screen readers, e.g. "Sort issues". */
  menuLabel: string;
  className?: string;
};

/**
 * A bordered "Sort Priority ⌄" style button opening a list of links. Each
 * choice is a link, so it lives in the URL.
 */
export function LinkMenu({
  prefix,
  current,
  options,
  menuLabel,
  className,
}: LinkMenuProps) {
  const currentLabel = options.find((o) => o.key === current)?.label ?? '';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex h-(--space-8) shrink-0 items-center gap-(--space-2) rounded-(--radius-md) border border-(--color-border-control) pr-(--space-2) pl-(--space-3) whitespace-nowrap [font:var(--font-label-md)] hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
            className,
          )}
        >
          {prefix && (
            <span className="text-(--color-text-tertiary)">{prefix}</span>
          )}
          <span className="text-(--color-text-primary)">{currentLabel}</span>
          <ArrowDown
            size={14}
            aria-hidden="true"
            className="text-(--color-text-tertiary)"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={menuLabel}
        align="end"
        className="flex min-w-(--space-40) flex-col p-(--space-1)"
      >
        {options.map((option) => (
          <PopoverClose key={option.key} asChild>
            <Link
              href={option.href}
              scroll={false}
              aria-current={option.key === current ? 'true' : undefined}
              className={cn(
                'flex min-h-(--space-9) items-center rounded-(--radius-sm) px-(--space-2-5) whitespace-nowrap [font:var(--font-label-md)] hover:bg-(--color-surface-base) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
                option.key === current
                  ? 'text-(--color-brand-accent)'
                  : 'text-(--color-text-primary)',
              )}
            >
              {option.label}
            </Link>
          </PopoverClose>
        ))}
      </PopoverContent>
    </Popover>
  );
}
