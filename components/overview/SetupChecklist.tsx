'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { buttonVariants } from '@/components/ui/Button';
import { Check } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import {
  setupHiddenCookie,
  setupProgress,
  type SetupStep,
} from '@/lib/setup-checklist';

export function SetupProgressBar({
  steps,
  className,
}: {
  steps: SetupStep[];
  className?: string;
}) {
  const { done, total } = setupProgress(steps);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'h-(--space-1) overflow-hidden rounded-full bg-(--color-border-strong)',
        className,
      )}
    >
      <div
        className="h-full rounded-full bg-(--color-brand-accent)"
        style={{ width: `${(done / total) * 100}%` }}
      />
    </div>
  );
}

/**
 * "Set up OpsLens" on the Brief (UX audit d3, Figma 353:4810): five steps
 * ticked from the workspace's own records. "Hide for now" sets a cookie for
 * this workspace in this browser, so the server stops sending it (here and
 * in the sidebar) without a flash on the next load.
 */
export function SetupChecklist({
  organizationId,
  steps,
}: {
  organizationId: string;
  steps: SetupStep[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { done, total } = setupProgress(steps);

  function hide() {
    document.cookie = `${setupHiddenCookie(organizationId)}=1; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <section
      id="setup"
      aria-labelledby="setup-title"
      className="flex scroll-mt-(--space-6) flex-col rounded-(--radius-lg) border border-(--color-border-subtle) bg-(--color-surface-elevated) px-(--space-5) pt-(--space-4) pb-(--space-2)"
    >
      <div className="flex flex-wrap items-baseline gap-x-(--space-3)">
        <h2
          id="setup-title"
          className="flex-1 text-(--color-text-primary) [font:var(--font-h3)] max-md:basis-full"
        >
          Set up OpsLens
        </h2>
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          {done} of {total} done
        </p>
        <button
          type="button"
          onClick={hide}
          disabled={pending}
          className="rounded-(--radius-sm) text-(--color-text-secondary) [font:var(--font-label-md)] hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-60"
        >
          Hide for now
        </button>
      </div>
      <SetupProgressBar steps={steps} className="my-(--space-3)" />
      <ol>
        {steps.map((step) => (
          <li
            key={step.key}
            className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-2) border-t border-(--color-border-subtle) py-(--space-3)"
          >
            <span
              className={cn(
                'grid size-(--space-5) shrink-0 place-items-center rounded-full',
                step.done
                  ? 'bg-(--color-success) text-(--color-surface-base)'
                  : 'border-[1.5px] border-(--color-text-tertiary)',
              )}
            >
              {step.done && <Check className="size-(--space-3)" />}
              <span className="sr-only">{step.done ? 'Done:' : 'To do:'}</span>
            </span>
            <div className="min-w-0 flex-1 max-md:basis-[calc(100%-var(--space-8))]">
              <p
                className={cn(
                  'font-semibold [font:var(--font-body)]',
                  step.done
                    ? 'text-(--color-text-tertiary) line-through'
                    : 'text-(--color-text-primary)',
                )}
              >
                {step.title}
              </p>
              <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
                {step.detail}
              </p>
            </div>
            {step.next?.kind === 'link' && (
              <Link
                href={step.next.href}
                className={cn(
                  buttonVariants({ size: 'sm' }),
                  'max-md:ml-(--space-8)',
                )}
              >
                {step.next.label}
              </Link>
            )}
            {step.next?.kind === 'note' && (
              <p className="text-(--color-text-tertiary) [font:var(--font-caption)] max-md:ml-(--space-8)">
                {step.next.text}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
