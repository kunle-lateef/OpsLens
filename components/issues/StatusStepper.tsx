import { cn } from '@/lib/cn';
import type { StatusStep } from '@/lib/issue-detail';

type IssueStatus =
  | 'Detected'
  | 'Reviewed'
  | 'Acknowledged'
  | 'InProgress'
  | 'Resolved'
  | 'Dismissed';

// Proposed mapping, not yet confirmed with the developer — see
// design-system.md's IssueStatus table.
const STATUS_TOKEN: Record<IssueStatus, string> = {
  Detected: '--color-neutral',
  Reviewed: '--color-neutral',
  Acknowledged: '--color-brand-accent',
  InProgress: '--color-brand-accent',
  Resolved: '--color-success',
  Dismissed: '--color-neutral',
};

const STEPS: IssueStatus[] = [
  'Detected',
  'Reviewed',
  'Acknowledged',
  'InProgress',
  'Resolved',
];

/** A step as the detailed stepper shows it: "today, 06:10 · Funmi". */
export type StepperStep = Pick<
  StatusStep,
  'status' | 'label' | 'shortLabel' | 'state'
> & { detail: string | null };

type StatusStepperProps = {
  status: IssueStatus;
  /**
   * When given, the detailed stepper from Issue Detail (Figma 291:397):
   * a dot and line per step with who moved it and when. Without it, the
   * compact inline list.
   */
  steps?: StepperStep[];
  className?: string;
};

const STATE_TEXT: Record<StatusStep['state'], string> = {
  done: 'done',
  skipped: 'skipped',
  current: 'current step',
  earlier: 'reached earlier, then moved back',
  upcoming: 'not yet',
};

/**
 * The only component that should render an Issue's lifecycle status — see
 * design-system.md's StatusStepper section:
 * Detected -> Reviewed -> Acknowledged -> InProgress -> Resolved/Dismissed.
 * Dismissed is a separate terminal branch, not a step on the line — shown
 * with strikethrough per the documented mapping.
 */
export function StatusStepper({
  status,
  steps,
  className,
}: StatusStepperProps) {
  if (steps) return <DetailedStepper steps={steps} className={className} />;

  if (status === 'Dismissed') {
    return (
      <span
        className={cn(
          'text-(--color-neutral) line-through [font:var(--font-label)]',
          className,
        )}
        aria-label="Dismissed"
      >
        Dismissed
      </span>
    );
  }

  const currentIndex = STEPS.indexOf(status);

  return (
    <ol
      className={cn(
        // flex-wrap — on narrow viewports this row was clipping instead of
        // scrolling, silently hiding "Resolved" entirely. Five short labels
        // read fine wrapped onto a second line; a scroll container would
        // just hide the same information behind a gesture instead.
        'flex flex-wrap items-center gap-(--space-2)',
        className,
      )}
      aria-label="Issue status"
    >
      {STEPS.map((step, index) => {
        const isComplete = index <= currentIndex;
        return (
          <li key={step} className="flex items-center gap-(--space-2)">
            <span
              aria-current={step === status ? 'step' : undefined}
              className="flex items-center gap-(--space-1) [font:var(--font-label)]"
              style={{
                color: isComplete
                  ? `var(${STATUS_TOKEN[step]})`
                  : 'var(--color-text-tertiary)',
              }}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-(--radius-full)"
                style={{
                  backgroundColor: isComplete
                    ? `var(${STATUS_TOKEN[step]})`
                    : 'var(--color-border-strong)',
                }}
              />
              {step}
            </span>
            {index < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className="h-px w-(--space-4) bg-(--color-border-subtle)"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function DetailedStepper({
  steps,
  className,
}: {
  steps: StepperStep[];
  className?: string;
}) {
  // "Now" sits above the current step's name (UX audit r3); the other
  // columns keep an empty line so the names stay level.
  const hasCurrent = steps.some((step) => step.state === 'current');
  return (
    <ol aria-label="Issue status" className={cn('grid grid-cols-5', className)}>
      {steps.map((step, index) => {
        const next = steps[index + 1];
        const reached = step.state === 'done' || step.state === 'current';
        return (
          <li
            key={step.status}
            aria-current={step.state === 'current' ? 'step' : undefined}
            className="flex min-w-0 flex-col gap-(--space-2)"
          >
            <div aria-hidden="true" className="flex items-center">
              <span
                className={cn(
                  'size-(--space-3) shrink-0 rounded-(--radius-full) border-2',
                  step.state === 'done' &&
                    (step.status === 'Dismissed'
                      ? 'border-(--color-neutral) bg-(--color-neutral)'
                      : 'border-(--color-success) bg-(--color-success)'),
                  step.state === 'current' &&
                    'border-(--color-brand-accent) bg-(--color-brand-tint-medium)',
                  step.state === 'earlier' && 'border-(--color-success)',
                  (step.state === 'skipped' || step.state === 'upcoming') &&
                    'border-(--color-border-strong)',
                )}
              />
              {next && (
                <span
                  className={cn(
                    'h-0.5 flex-1',
                    reached &&
                      (next.state === 'done' || next.state === 'current')
                      ? 'bg-(--color-success)'
                      : 'bg-(--color-border-subtle)',
                  )}
                />
              )}
            </div>
            {hasCurrent && (
              <span
                aria-hidden="true"
                className="-mb-(--space-1) text-(--color-brand-accent) uppercase [font:var(--font-mono-caption)]"
              >
                {step.state === 'current' ? 'Now' : '\u00a0'}
              </span>
            )}
            <span
              className={cn(
                'pr-(--space-2) [font:var(--font-caption)] sm:[font:var(--font-label-md)]',
                reached || step.state === 'earlier'
                  ? 'text-(--color-text-primary)'
                  : 'text-(--color-text-tertiary)',
                step.status === 'Dismissed' && 'line-through',
              )}
            >
              <span className="sm:hidden">{step.shortLabel}</span>
              <span className="hidden sm:inline">{step.label}</span>
              <span className="sr-only">, {STATE_TEXT[step.state]}</span>
            </span>
            <span className="hidden pr-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)] sm:line-clamp-2">
              {step.detail ?? '—'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
