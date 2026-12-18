import Link from 'next/link';

import { buttonVariants } from '@/components/ui/Button';
import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { EvidencePanel } from '@/components/issues/EvidencePanel';
import { cn } from '@/lib/cn';
import type { MorningBriefData } from '@/lib/morning-brief';

type BriefRecommendationProps = {
  recommendation: MorningBriefData['topRecommendation'];
  /** Suggestions waiting across the organization; shown on phones. */
  pendingCount?: number;
  className?: string;
};

const CARD_CLASSES =
  'flex flex-col gap-(--space-3) rounded-(--radius-lg) border border-(--color-border-subtle) bg-(--color-surface-elevated) px-(--space-5) py-(--space-4)';

/**
 * The one decision to make today (Figma "Recommendation · with reasons"):
 * the pending recommendation on the highest-priority issue, with the
 * evidence behind it shown as rows — never hidden — and its confidence
 * beside the label. Deciding happens on the issue itself, so this only
 * links there. On phones the page moves it above the headline and it reads
 * "Needs your decision" with the waiting count (UX audit m1, Figma 352:415).
 */
export function BriefRecommendation({
  recommendation,
  pendingCount = 1,
  className,
}: BriefRecommendationProps) {
  if (!recommendation) {
    return (
      <section
        aria-label="Recommendation"
        className={cn(CARD_CLASSES, className)}
      >
        <p className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
          Recommendation
        </p>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          Nothing to decide yet. OpsLens suggests a next step once an issue has
          enough evidence behind it.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="brief-recommendation-title"
      className={cn(CARD_CLASSES, className)}
    >
      <div className="flex flex-wrap items-center gap-(--space-2)">
        <p className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
          <span className="md:hidden">
            Needs your decision · {Math.max(1, pendingCount)}
          </span>
          <span className="max-md:hidden">Recommendation</span>
        </p>
        <ConfidenceTag confidence={recommendation.confidence} />
      </div>

      <h2
        id="brief-recommendation-title"
        className="text-(--color-text-primary) [font:var(--font-h2)]"
      >
        {recommendation.title}
      </h2>

      <EvidencePanel variant="rows" evidence={recommendation.evidence} />

      <div className="flex flex-col gap-(--space-3) pt-(--space-1) md:flex-row md:items-center">
        <Link
          href={`/issues/${recommendation.issueId}`}
          className={cn(
            buttonVariants({ size: 'sm' }),
            'h-(--space-11) w-full shrink-0 md:h-(--space-8) md:w-auto',
          )}
        >
          Decide on the issue
          <span className="sr-only">: {recommendation.issueTitle}</span>
        </Link>
        <p className="text-center text-(--color-text-tertiary) [font:var(--font-caption)] md:hidden">
          Accept, modify or reject there, with all the evidence
        </p>
        {recommendation.rationale && (
          <p className="line-clamp-2 text-(--color-text-tertiary) [font:var(--font-caption)]">
            {recommendation.rationale}
          </p>
        )}
      </div>
    </section>
  );
}
