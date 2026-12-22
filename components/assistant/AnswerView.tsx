'use client';

import Link from 'next/link';
import { useState } from 'react';

import { submitFeedback } from '@/app/(dashboard)/assistant/actions';
import { buttonVariants } from '@/components/ui/Button';
import { EVIDENCE_SOURCE } from '@/lib/assistant-facts';
import {
  CONFIDENCE_TEXT,
  INSUFFICIENT_TEXT,
  TOO_BROAD_TEXT,
  answerSources,
  outOfScopeText,
  type StoredAnswer,
} from '@/lib/assistant';
import { cn } from '@/lib/cn';

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';
const CAPTION = 'text-(--color-text-tertiary) [font:var(--font-caption)]';
const LINK =
  'rounded-(--radius-sm) text-(--color-brand-accent) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

export const PILL =
  'inline-flex min-h-(--space-9) items-center rounded-(--radius-full) border border-(--color-border-control) px-(--space-3) text-left text-(--color-text-secondary) [font:var(--font-label-md)] hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50';

type Variant = 'page' | 'panel';

function Part({
  label,
  first,
  variant,
  children,
}: {
  label: string;
  first?: boolean;
  variant: Variant;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-(--space-2)',
        variant === 'page'
          ? 'px-(--space-5) py-(--space-4) sm:flex-row sm:gap-(--space-4)'
          : 'p-(--space-3)',
        !first && 'border-t border-(--color-border-subtle)',
      )}
    >
      <h3
        className={cn(
          KICKER,
          'shrink-0',
          variant === 'page' && 'sm:w-(--space-24)',
        )}
      >
        {label}
      </h3>
      <div className="flex min-w-0 flex-1 flex-col gap-(--space-2)">
        {children}
      </div>
    </div>
  );
}

function measuredNote(answer: StoredAnswer) {
  return answer.measured.some((fact) => fact.source === EVIDENCE_SOURCE)
    ? 'From your data and this issue’s recorded evidence'
    : 'Counted from your data by OpsLens';
}

function CompactMeasuredRows({ answer }: { answer: StoredAnswer }) {
  const sources = [
    ...new Map(answer.measured.map((f) => [f.source, f.href])).entries(),
  ];
  return (
    <>
      <ul className="flex flex-col gap-(--space-2)">
        {answer.measured.map((fact) => (
          <li key={fact.ref} className="flex items-baseline gap-(--space-2)">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                {fact.label}
              </span>
              {fact.baseline && (
                <span className={CAPTION}>{fact.baseline}</span>
              )}
            </span>
            <span className="shrink-0 text-(--color-text-primary) tabular-nums! [font:var(--font-figure-caption)]">
              <span className="font-bold">{fact.value}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap gap-x-(--space-2) [font:var(--font-caption)]">
        {sources.map(([source, href]) => (
          <Link key={source} href={href} className={LINK}>
            {source}
          </Link>
        ))}
      </p>
    </>
  );
}

function MeasuredRows({
  answer,
  variant,
}: {
  answer: StoredAnswer;
  variant: Variant;
}) {
  if (variant === 'panel') return <CompactMeasuredRows answer={answer} />;
  return (
    <ul>
      {answer.measured.map((fact) => (
        <li
          key={fact.ref}
          className="flex flex-wrap items-baseline gap-x-(--space-3) gap-y-(--space-0-5) border-t border-(--color-border-subtle) py-(--space-2) first:border-t-0 first:pt-0"
        >
          <span className="min-w-0 flex-1 basis-full text-(--color-text-secondary) [font:var(--font-body)] sm:basis-0">
            {fact.label}
          </span>
          <span className="text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)] sm:w-(--space-24) sm:text-right">
            <span className="font-bold">{fact.value}</span>
          </span>
          <span className={cn(CAPTION, 'sm:w-(--space-36) sm:text-right')}>
            {fact.baseline ?? ''}
          </span>
          <Link
            href={fact.href}
            className={cn(
              LINK,
              '[font:var(--font-caption)] sm:w-(--space-28) sm:text-right',
            )}
          >
            {fact.source}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const FEEDBACK = [
  ['Helpful', 'Helpful'],
  ['NotHelpful', 'Not helpful'],
  ['Incorrect', 'Incorrect'],
  ['MissingContext', 'Missing context'],
] as const;

type FeedbackType = (typeof FEEDBACK)[number][0];

function Feedback({ interactionId }: { interactionId: string }) {
  const [chosen, setChosen] = useState<FeedbackType | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(type: FeedbackType) {
    setPending(true);
    setError(null);
    const result = await submitFeedback({
      targetType: 'AIInteraction',
      targetId: interactionId,
      type,
    });
    setPending(false);
    if (result.ok) setChosen(type);
    else setError(result.error.message);
  }

  return (
    <div className="flex flex-wrap items-center gap-(--space-2) border-t border-(--color-border-subtle) pt-(--space-3)">
      <p className={CAPTION} id={`feedback-${interactionId}`}>
        {chosen ? 'Thanks — noted.' : 'Was this answer right?'}
      </p>
      <div
        role="group"
        aria-labelledby={`feedback-${interactionId}`}
        className="flex flex-wrap gap-(--space-2)"
      >
        {FEEDBACK.map(([type, label]) => (
          <button
            key={type}
            type="button"
            aria-pressed={chosen === type}
            disabled={pending}
            onClick={() => choose(type)}
            className={cn(
              PILL,
              'min-h-(--space-8)',
              chosen === type &&
                'border-(--color-border-selected) bg-(--color-brand-tint-medium) text-(--color-text-primary)',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p
          role="alert"
          className="w-full text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * One answered question (Figma "Assistant — Answer", 69:623, and "Answer
 * states", 286:2996). Every number shown is OpsLens's own count; the model
 * only chose which facts to show — see lib/assistant.ts.
 */
export function AnswerView({
  question,
  askedAt,
  answer,
  interactionId,
  organizationName,
  onAsk,
  variant = 'page',
  issueId,
}: {
  question: string;
  /** "07:31" */
  askedAt: string;
  answer: StoredAnswer;
  interactionId: string | null;
  organizationName: string;
  onAsk: (question: string) => void;
  /** 'panel' is the Ask panel on Issue Detail, which shows the question itself. */
  variant?: Variant;
  /** The issue the panel is on — a next step linked to it needs no link. */
  issueId?: string;
}) {
  const panel = variant === 'panel';
  const sources = answerSources(answer);
  const confidence =
    answer.kind === 'insufficient'
      ? 'InsufficientEvidence'
      : (answer.likelyWhy?.confidence ?? null);

  const meta = [
    `Asked ${askedAt}`,
    sources.length > 0 &&
      `from ${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`,
  ].filter(Boolean);

  return (
    <article
      className={cn(
        'flex flex-col',
        panel ? 'gap-(--space-3)' : 'gap-(--space-6)',
      )}
      aria-labelledby={panel ? undefined : 'answer-question'}
      aria-label={panel ? 'Answer' : undefined}
    >
      {!panel && (
        <header className="flex flex-col gap-(--space-2)">
          <h1
            id="answer-question"
            className="break-words text-(--color-text-primary) [font:var(--font-h1)]"
          >
            {question}
          </h1>
          <p className="flex flex-wrap gap-x-(--space-2) [font:var(--font-caption)]">
            <span className="text-(--color-text-tertiary)">
              {meta.join(' · ')}
            </span>
            {confidence && (
              <>
                <span
                  aria-hidden="true"
                  className="text-(--color-text-tertiary)"
                >
                  ·
                </span>
                <span
                  className={
                    confidence === 'InsufficientEvidence' ||
                    confidence === 'Low'
                      ? 'text-(--color-high)'
                      : 'text-(--color-text-secondary)'
                  }
                >
                  Confidence: {CONFIDENCE_TEXT[confidence]}
                </span>
              </>
            )}
          </p>
        </header>
      )}

      {answer.kind === 'answered' && (
        <>
          <p
            className={cn(
              'text-(--color-text-primary)',
              panel ? '[font:var(--font-body)]' : '[font:var(--font-h2)]',
            )}
          >
            <span className={panel ? 'font-medium' : undefined}>
              {answer.answer}
            </span>
          </p>
          <div className="overflow-hidden rounded-(--radius-lg) border border-(--color-border-subtle)">
            <Part label="Measured" first variant={variant}>
              <MeasuredRows answer={answer} variant={variant} />
              <p className={CAPTION}>{measuredNote(answer)}</p>
            </Part>
            {answer.likelyWhy && (
              <Part label="Likely why" variant={variant}>
                <p
                  className={cn(
                    'text-(--color-text-primary)',
                    panel
                      ? '[font:var(--font-caption)]'
                      : '[font:var(--font-body)]',
                  )}
                >
                  {answer.likelyWhy.text}
                </p>
                <p className={CAPTION}>
                  Confidence: {CONFIDENCE_TEXT[answer.likelyWhy.confidence]} ·{' '}
                  {answer.likelyWhy.basis}
                </p>
              </Part>
            )}
            {answer.notSure && (
              <Part label="Not sure yet" variant={variant}>
                <p
                  className={cn(
                    'text-(--color-text-primary)',
                    panel
                      ? '[font:var(--font-caption)]'
                      : '[font:var(--font-body)]',
                  )}
                >
                  {answer.notSure.text}
                </p>
                {answer.notSure.dataLink && (
                  <Link
                    href="/data"
                    className={cn(
                      LINK,
                      'self-start [font:var(--font-caption)]',
                    )}
                  >
                    Check Your data
                  </Link>
                )}
              </Part>
            )}
          </div>
        </>
      )}

      {answer.kind === 'insufficient' && (
        <>
          <p
            className={cn(
              'text-(--color-text-primary)',
              panel
                ? '[font:var(--font-body-emphasis)]'
                : '[font:var(--font-h3)]',
            )}
          >
            {INSUFFICIENT_TEXT}
          </p>
          <div className="overflow-hidden rounded-(--radius-lg) border border-(--color-border-subtle)">
            {(answer.answer || answer.measured.length > 0) && (
              <Part label="What I do have" first variant={variant}>
                {answer.answer && (
                  <p
                    className={cn(
                      'text-(--color-text-primary)',
                      panel
                        ? '[font:var(--font-caption)]'
                        : '[font:var(--font-body)]',
                    )}
                  >
                    {answer.answer}
                  </p>
                )}
                {answer.measured.length > 0 && (
                  <MeasuredRows answer={answer} variant={variant} />
                )}
              </Part>
            )}
            {answer.notSure && (
              <Part
                label="What’s missing"
                first={!answer.answer && answer.measured.length === 0}
                variant={variant}
              >
                <p
                  className={cn(
                    'text-(--color-text-primary)',
                    panel
                      ? '[font:var(--font-caption)]'
                      : '[font:var(--font-body)]',
                  )}
                >
                  {answer.notSure.text}
                </p>
                {answer.notSure.dataLink && (
                  <Link
                    href="/data"
                    className={cn(
                      LINK,
                      'self-start [font:var(--font-caption)]',
                    )}
                  >
                    Check Your data
                  </Link>
                )}
              </Part>
            )}
          </div>
        </>
      )}

      {(answer.kind === 'out_of_scope' || answer.kind === 'too_broad') && (
        <div className="flex flex-col gap-(--space-3)">
          <p
            className={cn(
              'text-(--color-text-primary)',
              panel
                ? '[font:var(--font-body-emphasis)]'
                : '[font:var(--font-h3)]',
            )}
          >
            {answer.kind === 'too_broad'
              ? TOO_BROAD_TEXT
              : outOfScopeText(organizationName)}
          </p>
          {answer.kind === 'out_of_scope' && (
            <h2 className={KICKER}>You could ask instead</h2>
          )}
          <div className="flex flex-wrap gap-(--space-2)">
            {answer.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onAsk(suggestion)}
                className={PILL}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      {answer.nextStep && (
        <section
          aria-labelledby={panel ? 'panel-next-step' : 'answer-next-step'}
          className={cn(
            'flex flex-col items-start gap-(--space-2) rounded-(--radius-lg) border border-(--color-border-selected)',
            panel ? 'p-(--space-3)' : 'p-(--space-4)',
          )}
        >
          <h2
            id={panel ? 'panel-next-step' : 'answer-next-step'}
            className="text-(--color-brand-accent) uppercase [font:var(--font-mono-caption)]"
          >
            Suggested next step · you decide
          </h2>
          <p
            className={cn(
              'text-(--color-text-primary)',
              panel
                ? '[font:var(--font-body-emphasis)]'
                : '[font:var(--font-h3)]',
            )}
          >
            {answer.nextStep.text}
          </p>
          {answer.nextStep.issue && answer.nextStep.issue.id !== issueId && (
            <Link
              href={`/issues/${answer.nextStep.issue.id}`}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Open the issue
              <span className="sr-only">: {answer.nextStep.issue.title}</span>
            </Link>
          )}
        </section>
      )}

      {interactionId && answer.kind !== 'too_broad' && (
        <Feedback interactionId={interactionId} />
      )}
    </article>
  );
}
