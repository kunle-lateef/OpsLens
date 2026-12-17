'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { generateReport } from '@/app/(dashboard)/reports/actions';

/**
 * Writes a report covering the last 7 days and opens it. There's no
 * schedule yet, so this is the only way a report gets written. 'primary'
 * is the empty state's call to action; 'quiet' sits under the rail.
 */
export function GenerateReportButton({
  variant = 'primary',
  earlierWeek,
}: {
  variant?: 'primary' | 'quiet';
  /**
   * Set when the last 7 days have no records: the last week that has
   * some, which the button offers instead. `param` is its last day.
   */
  earlierWeek?: { param: string; label: string };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    setError(null);
    startTransition(async () => {
      const result = await generateReport(earlierWeek?.param);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      router.push(`/reports/${result.data.reportId}`);
    });
  }

  return (
    <div className="flex flex-col gap-(--space-2)">
      <Button
        onClick={handleClick}
        disabled={isPending}
        aria-busy={isPending}
        variant={variant === 'quiet' ? 'secondary' : 'primary'}
        size={variant === 'quiet' ? 'sm' : 'md'}
      >
        {isPending
          ? 'Writing the report…'
          : earlierWeek
            ? `Report on ${earlierWeek.label}`
            : 'Write this week’s report'}
      </Button>
      {variant === 'quiet' && !error && (
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          {earlierWeek
            ? 'The last 7 days have no records, so this covers the last week that does.'
            : 'Covers the last 7 days.'}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
