'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { decideOnRecommendation } from '@/app/(dashboard)/issues/actions';
import { cn } from '@/lib/cn';

const DECISION_TOAST: Record<
  'Accepted' | 'Rejected' | 'Modified' | 'Dismissed',
  string
> = {
  Accepted: 'Recommendation accepted',
  Rejected: 'Recommendation rejected',
  Modified: 'Recommendation marked as modified',
  Dismissed: 'Recommendation dismissed',
};

export type RecommendationData = {
  id: string;
  title: string;
  description: string | null;
  expectedImpact: string | null;
  rationale: string | null;
  confidence: 'High' | 'Medium' | 'Low' | 'InsufficientEvidence';
  status:
    | 'Pending'
    | 'Accepted'
    | 'Rejected'
    | 'Modified'
    | 'Dismissed'
    | 'Completed';
};

const STATUS_LABEL: Record<RecommendationData['status'], string> = {
  Pending: 'Pending your decision',
  Accepted: 'Accepted',
  Rejected: 'Rejected',
  Modified: 'Modified',
  Dismissed: 'Dismissed',
  Completed: 'Completed',
};

export type Decision = 'Accepted' | 'Rejected' | 'Modified' | 'Dismissed';

/** What the pressed decision button says while it saves (UX audit r5). */
export const DECISION_PENDING: Record<Decision, string> = {
  Accepted: 'Accepting…',
  Modified: 'Saving…',
  Rejected: 'Rejecting…',
  Dismissed: 'Dismissing…',
};

/**
 * Records a decision on a recommendation, shared by the card and Issue
 * Detail's mobile decision bar so both behave the same. The server enforces
 * that a decided recommendation can't be decided again.
 */
export function useRecommendationDecision(recommendationId: string) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pressed, setPressed] = useState<Decision | null>(null);

  function decide(decision: Decision) {
    setError(null);
    setPressed(decision);
    startTransition(async () => {
      const result = await decideOnRecommendation({
        recommendationId,
        decision,
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      toast.success(DECISION_TOAST[decision]);
      router.refresh();
    });
  }

  /** Only the pressed button shows it's working; the rest just disable. */
  function buttonState(decision: Decision) {
    return {
      disabled: isPending,
      pending: isPending && pressed === decision,
      pendingLabel: DECISION_PENDING[decision],
    };
  }

  return { decide, isPending, error, buttonState };
}

/**
 * A recommendation supports a human decision — it never applies itself.
 * Once decided, the decision is immutable historical fact (enforced
 * server-side in decideOnRecommendation, not just hidden here) — see
 * AGENTS.md's Non-Negotiable #3.
 */
export function RecommendationCard({
  recommendation,
  variant = 'card',
  decidedNote,
  className,
}: {
  recommendation: RecommendationData;
  /**
   * 'card' (default): a Card. 'plain': no card, a labelled "Suggested next
   * step" block for the Issues preview pane (Figma 213:433), with Dismiss
   * set apart from the other decisions. 'decision': Issue Detail's Decision
   * section (Figma 297:392) — a pending one is the bordered "not decided"
   * block; a decided one shrinks to a one-line record (297:419).
   */
  variant?: 'card' | 'plain' | 'decision';
  /** Who decided and when, for a decided 'decision' row: "Accepted by Ada · today, 11:40". */
  decidedNote?: string;
  className?: string;
}) {
  const { decide, error, buttonState } = useRecommendationDecision(
    recommendation.id,
  );

  const isDecided = recommendation.status !== 'Pending';

  if (variant === 'decision' && isDecided) {
    const settledWell =
      recommendation.status === 'Accepted' ||
      recommendation.status === 'Completed';
    return (
      <div
        className={cn(
          'flex items-center gap-(--space-3) rounded-(--radius-lg) border border-(--color-border-subtle) px-(--space-4) py-(--space-3)',
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-(--space-2) shrink-0 rounded-(--radius-full)',
            settledWell ? 'bg-(--color-success)' : 'bg-(--color-neutral)',
          )}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
          <p
            className={cn(
              'text-(--color-text-primary) [font:var(--font-body-emphasis)]',
              recommendation.status === 'Dismissed' &&
                'text-(--color-text-secondary) line-through',
            )}
          >
            {recommendation.title}
          </p>
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            {decidedNote ?? STATUS_LABEL[recommendation.status]}
          </p>
        </div>
        <p className="hidden shrink-0 text-(--color-text-tertiary) [font:var(--font-caption)] sm:block">
          Can’t be changed by a later analysis
        </p>
      </div>
    );
  }

  const isDecision = variant === 'decision';
  const isPlain = variant === 'plain' || isDecision;
  const Wrapper = isPlain ? 'section' : Card;

  return (
    <Wrapper
      aria-label={isPlain ? 'Suggested next step' : undefined}
      className={cn(
        'flex flex-col',
        isPlain ? 'gap-(--space-3)' : 'gap-(--space-2)',
        isDecision &&
          'rounded-(--radius-xl) border border-(--color-border-selected) px-(--space-5) py-(--space-4)',
        className,
      )}
    >
      {isPlain ? (
        <>
          <div className="flex items-center gap-(--space-2)">
            <span
              className={cn(
                'uppercase [font:var(--font-mono-caption)]',
                isDecision
                  ? 'text-(--color-brand-accent)'
                  : 'text-(--color-text-tertiary)',
              )}
            >
              {isDecision
                ? 'Suggested next step · not decided'
                : 'Suggested next step'}
            </span>
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-(--color-border-subtle)"
            />
            <ConfidenceTag confidence={recommendation.confidence} />
          </div>
          <p className="text-(--color-text-primary) [font:var(--font-h3)]">
            {recommendation.title}
          </p>
        </>
      ) : (
        <div className="flex items-center justify-between">
          <span className="[font:var(--font-h3)]">{recommendation.title}</span>
          <ConfidenceTag confidence={recommendation.confidence} />
        </div>
      )}
      {recommendation.description && (
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          {recommendation.description}
        </p>
      )}
      {recommendation.expectedImpact && (
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          Expected impact: {recommendation.expectedImpact}
        </p>
      )}
      {recommendation.rationale && (
        <p className="whitespace-pre-wrap text-(--color-text-tertiary) [font:var(--font-caption)]">
          {recommendation.rationale}
        </p>
      )}

      {isDecided ? (
        <span
          className={`self-start [font:var(--font-label)] ${
            recommendation.status === 'Accepted'
              ? 'text-(--color-success)'
              : 'text-(--color-neutral) line-through'
          }`}
        >
          {STATUS_LABEL[recommendation.status]}
        </span>
      ) : (
        <div className="flex flex-col gap-(--space-2)">
          <div className="flex flex-wrap gap-(--space-2)">
            <Button
              size="sm"
              {...buttonState('Accepted')}
              onClick={() => decide('Accepted')}
              className={cn(isDecision && 'max-md:hidden')}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="secondary"
              {...buttonState('Modified')}
              onClick={() => decide('Modified')}
              className={cn(isDecision && 'max-md:hidden')}
            >
              Modify
            </Button>
            <Button
              size="sm"
              variant="ghost"
              {...buttonState('Rejected')}
              onClick={() => decide('Rejected')}
              className={cn(isDecision && 'max-md:hidden')}
            >
              Reject
            </Button>
            <Button
              size="sm"
              variant="ghost"
              {...buttonState('Dismissed')}
              onClick={() => decide('Dismissed')}
              className={cn(isPlain && 'ml-auto')}
            >
              Dismiss
            </Button>
          </div>
          {isPlain && (
            <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              Each choice records your decision. OpsLens doesn’t act on it.
              {isDecision && (
                <span className="md:hidden">
                  {' '}
                  Accept, Modify and Reject are in the bar at the bottom.
                </span>
              )}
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
      )}
    </Wrapper>
  );
}
