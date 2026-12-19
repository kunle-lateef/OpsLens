import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';

import { Loader2 } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

// Exported so a Next <Link> can take button styling directly instead of
// wrapping a <button> in an <a> (nested interactive elements).
export const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-(--radius-md) [font:var(--font-label)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) disabled:opacity-50 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary:
          'bg-(--color-brand-solid) text-white hover:bg-(--color-brand-solid-hover) active:bg-(--color-brand-solid-pressed)',
        secondary:
          'bg-(--color-surface-elevated) text-(--color-text-primary) border border-(--color-border-control)',
        ghost:
          'bg-transparent text-(--color-text-primary) hover:bg-(--color-surface-elevated)',
      },
      size: {
        sm: 'h-(--space-8) px-(--space-3)',
        md: 'h-(--space-10) px-(--space-4)',
        lg: 'h-(--space-12) px-(--space-6)',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    /**
     * While a server action runs: the button disables itself, shows a
     * spinner and `pendingLabel` ("Accepting…"), keeps its width and tells
     * screen readers it's busy (UX audit r5). In a row of choices, set it
     * only on the one that was pressed.
     */
    pending?: boolean;
    pendingLabel?: ReactNode;
  };

export function Button({
  variant,
  size,
  className,
  pending = false,
  pendingLabel,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        buttonVariants({ variant, size }),
        // The pressed button stays at full strength while it works.
        pending && 'disabled:opacity-100',
        className,
      )}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pendingLabel === undefined && !pending ? (
        children
      ) : (
        // Both labels share one grid cell, so the wider one sets the width
        // and the button doesn't jump when it starts working.
        <span className="inline-grid items-center justify-items-center">
          <span
            aria-hidden={pending || undefined}
            className={cn(
              'col-start-1 row-start-1 inline-flex items-center gap-(--space-1-5)',
              pending && 'invisible',
            )}
          >
            {children}
          </span>
          <span
            aria-hidden={!pending || undefined}
            className={cn(
              'col-start-1 row-start-1 inline-flex items-center gap-(--space-1-5)',
              !pending && 'invisible',
            )}
          >
            <Loader2
              size={14}
              aria-hidden="true"
              className="shrink-0 animate-spin motion-reduce:animate-none"
            />
            {pendingLabel ?? children}
          </span>
        </span>
      )}
    </button>
  );
}
