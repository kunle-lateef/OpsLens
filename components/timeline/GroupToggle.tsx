'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { cn } from '@/lib/cn';

type GroupToggleProps = {
  checked: boolean;
  /** Where the page goes when the switch flips. */
  href: string;
  className?: string;
};

/**
 * "Group related events" (Figma 220:389). A real switch for assistive tech;
 * the choice itself lives in the URL.
 */
export function GroupToggle({ checked, href, className }: GroupToggleProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={isPending}
      onClick={() =>
        startTransition(() => router.push(href, { scroll: false }))
      }
      className={cn(
        'flex shrink-0 items-center gap-(--space-2) rounded-(--radius-sm) text-(--color-text-secondary) [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-60',
        className,
      )}
    >
      Group related events
      <span
        aria-hidden="true"
        className={cn(
          'flex h-(--space-5) w-(--space-8) items-center rounded-(--radius-full) p-(--space-0-5) transition-colors',
          checked ? 'bg-(--color-brand-solid)' : 'bg-(--color-border-strong)',
        )}
      >
        <span
          className={cn(
            'size-(--space-4) rounded-(--radius-full) bg-white transition-transform',
            checked && 'translate-x-(--space-3)',
          )}
        />
      </span>
    </button>
  );
}
