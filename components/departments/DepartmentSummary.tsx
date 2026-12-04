import Link from 'next/link';

import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { cn } from '@/lib/cn';
import type { LikelyWhy } from '@/lib/department-data';

const LABEL =
  'w-(--space-28) shrink-0 text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

/**
 * "What changed / Likely why" on a department view (Figma 238:370). What
 * changed comes from the metrics, worked out by the formula in
 * lib/departments.ts. Likely why is only shown when an open issue's
 * analysis recorded a root cause, always with its confidence and a link to
 * the evidence. Nothing renders when there's neither.
 */
export function DepartmentSummary({
  whatChanged,
  likelyWhy,
  className,
}: {
  whatChanged: string | null;
  likelyWhy: LikelyWhy | null;
  className?: string;
}) {
  if (!whatChanged && !likelyWhy) return null;
  const row =
    'flex flex-col gap-(--space-2) px-(--space-5) py-(--space-4) md:flex-row md:gap-(--space-4)';

  return (
    <section
      aria-label="Summary"
      className={cn(
        'flex flex-col divide-y divide-(--color-border-subtle) rounded-(--radius-xl) border border-(--color-border-subtle) bg-(--color-surface-elevated)',
        className,
      )}
    >
      {whatChanged && (
        <div className={row}>
          <h2 className={LABEL}>What changed</h2>
          <div className="flex flex-1 flex-col gap-(--space-1)">
            <p className="text-(--color-text-primary) [font:var(--font-body)]">
              {whatChanged}
            </p>
            <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              From the metrics above
            </p>
          </div>
        </div>
      )}
      {likelyWhy && (
        <div className={row}>
          <h2 className={LABEL}>Likely why</h2>
          <div className="flex flex-1 flex-col gap-(--space-2)">
            <p className="text-(--color-text-primary) [font:var(--font-body)]">
              {likelyWhy.narrative}
            </p>
            <p className="flex flex-wrap items-center gap-x-(--space-2) gap-y-(--space-1) text-(--color-text-tertiary) [font:var(--font-caption)]">
              <ConfidenceTag confidence={likelyWhy.confidence} />
              <span>From the analysis of</span>
              <Link
                href={`/issues/${likelyWhy.issueId}`}
                className="rounded-(--radius-sm) text-(--color-brand-accent) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
              >
                {likelyWhy.issueTitle}
              </Link>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
