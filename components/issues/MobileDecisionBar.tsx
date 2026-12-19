'use client';

import { Button } from '@/components/ui/Button';

import { useRecommendationDecision } from './RecommendationCard';

// Issue Detail on phones (Figma 215:503, "Decision bar (fixed)"): the
// pending suggestion's Reject / Modify / Accept stay pinned to the bottom of
// the scrolling page, above the tab bar, so deciding never needs a scroll
// back to the Decision section. Dismiss stays in that section. Hidden from
// md up, where the section's own buttons are used.
export function MobileDecisionBar({
  recommendation,
}: {
  recommendation: { id: string; title: string };
}) {
  const { decide, error, buttonState } = useRecommendationDecision(
    recommendation.id,
  );

  return (
    <div
      role="region"
      aria-label="Decide on the suggested next step"
      className="sticky bottom-0 z-10 -mx-(--space-6) mt-(--space-6) -mb-(--space-6) flex flex-col gap-(--space-2) border-t border-(--color-border-subtle) bg-(--color-surface-base) px-(--space-4) py-(--space-3) md:hidden"
    >
      <p className="truncate text-(--color-text-secondary) [font:var(--font-caption)]">
        Suggested: {recommendation.title}
      </p>
      {error && (
        <p
          role="alert"
          className="text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}
      <div className="flex gap-(--space-2)">
        <Button
          variant="ghost"
          {...buttonState('Rejected')}
          onClick={() => decide('Rejected')}
        >
          Reject
        </Button>
        <Button
          variant="secondary"
          {...buttonState('Modified')}
          onClick={() => decide('Modified')}
        >
          Modify
        </Button>
        <Button
          className="flex-1"
          {...buttonState('Accepted')}
          onClick={() => decide('Accepted')}
        >
          Accept
        </Button>
      </div>
    </div>
  );
}
