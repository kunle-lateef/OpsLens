import { cn } from '@/lib/cn';
import { priorityLabelForScore } from '@/lib/prioritization';

type PriorityFactsProps = {
  score: number | null;
  algorithmVersion: number | null;
  /** The issue's place in the open list, ranked by priority. */
  rank: { position: number; total: number } | null;
  /** Context beside the label: severity, confidence, open for, impact. */
  rows: { label: string; value: string }[];
  className?: string;
};

/**
 * The priority block in Issue Detail's side rail (Figma 300:442). Users see
 * the label (Critical/High/Medium/Low), never the raw score — see
 * lib/prioritization.ts. The score comes from a fixed, versioned formula,
 * set when the issue is raised, and the block says so.
 */
export function PriorityFacts({
  score,
  algorithmVersion,
  rank,
  rows,
  className,
}: PriorityFactsProps) {
  return (
    <section
      aria-labelledby="priority-heading"
      className={cn('flex flex-col gap-(--space-2)', className)}
    >
      <h2
        id="priority-heading"
        className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]"
      >
        Priority
      </h2>
      <p className="flex flex-wrap items-baseline gap-x-(--space-2)">
        <span
          className={cn(
            '[font:var(--font-h2)]',
            score === null
              ? 'text-(--color-text-tertiary)'
              : 'text-(--color-text-primary)',
          )}
        >
          {score === null ? 'Not scored' : priorityLabelForScore(score)}
        </span>
        {rank && (
          <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
            #{rank.position} of {rank.total} open{' '}
            {rank.total === 1 ? 'issue' : 'issues'}
          </span>
        )}
      </p>

      <dl className="flex flex-col gap-(--space-2) pt-(--space-1)">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between gap-(--space-3) [font:var(--font-caption)]"
          >
            <dt className="text-(--color-text-secondary)">{row.label}</dt>
            <dd className="text-right text-(--color-text-primary)">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        {score === null
          ? 'No priority score was recorded for this issue, so it’s listed after scored ones.'
          : `Worked out by a fixed formula when the issue was raised, not by AI${
              algorithmVersion ? ` · method v${algorithmVersion}` : ''
            }`}
      </p>

      <details className="group">
        <summary className="cursor-pointer rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none">
          How priority works
        </summary>
        <p className="pt-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          OpsLens multiplies five things: how severe the issue is, how sure it
          is of the evidence, how much it affects operations, how many
          complaints came in after it was first spotted, and how long it had
          been building when the issue was raised. A finding it isn’t sure about
          ranks lower, however severe it looks.
        </p>
      </details>
    </section>
  );
}
