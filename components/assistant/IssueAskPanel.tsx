'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useState } from 'react';

import { AnswerView } from '@/components/assistant/AnswerView';
import { Alert, Composer, Working } from '@/components/assistant/AskView';
import { useAsk } from '@/components/assistant/useAsk';
import { Button } from '@/components/ui/Button';
import { MessageSquare, X } from '@/components/ui/icons';

const CAPTION = 'text-(--color-text-tertiary) [font:var(--font-caption)]';

/**
 * The Ask panel on Issue Detail (Figma "Ask panel on an issue", 285:232
 * before asking and 285:15 answered). A side panel, not a modal: the issue
 * stays readable and scrollable beside it, so the evidence an answer cites
 * is one glance away. Answers go through the same checks as the Ask page,
 * with this issue's evidence rows added as citable facts.
 */
export function IssueAskPanel({
  issueId,
  organizationName,
  evidenceFacts,
  questions,
}: {
  issueId: string;
  organizationName: string;
  /** How many of this issue's evidence rows the answer can cite. */
  evidenceFacts: number;
  questions: string[];
}) {
  const [open, setOpen] = useState(false);
  const { state, ask, busy } = useAsk(issueId);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen} modal={false}>
      <DialogPrimitive.Trigger asChild>
        <Button variant="secondary" size="sm" className="ml-auto">
          <MessageSquare size={16} aria-hidden="true" />
          Ask about this issue
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        {/* Phones only: dim the issue behind the sheet, as in Figma. It
            doesn't take taps, so the panel stays non-modal. */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 bg-(--color-overlay) sm:hidden"
        />
        <DialogPrimitive.Content
          // Reading the issue beside the panel shouldn't close it.
          onInteractOutside={(event) => event.preventDefault()}
          // Phones (Figma 288:713): a bottom sheet over most of the screen, with
          // the issue still showing above it. From sm up: the 440px side panel.
          className="fixed inset-x-0 bottom-0 z-50 flex h-[85dvh] w-full flex-col gap-(--space-4) rounded-t-(--radius-xl) border-t border-(--color-border-subtle) bg-(--color-surface-elevated) px-(--space-5) pt-(--space-2) pb-[calc(var(--space-5)+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(0_0_0/0.35)] focus-visible:outline-none sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:w-110 sm:rounded-none sm:border-t-0 sm:border-l sm:pt-(--space-4) sm:pb-(--space-5) sm:shadow-[-8px_0_24px_rgb(0_0_0/0.35)]"
        >
          <span
            aria-hidden="true"
            className="mx-auto -mb-(--space-2) h-1 w-(--space-9) shrink-0 rounded-full bg-(--color-border-strong) sm:hidden"
          />
          <div className="flex min-h-(--space-11) items-center gap-(--space-2)">
            <MessageSquare
              size={18}
              aria-hidden="true"
              className="shrink-0 text-(--color-brand-accent)"
            />
            <DialogPrimitive.Title className="min-w-0 flex-1 text-(--color-text-primary) [font:var(--font-h3)]">
              Ask about this issue
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              aria-label="Close"
              className="flex size-(--space-9) shrink-0 items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) hover:bg-(--color-surface-base) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
            >
              <X size={18} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          <div className="-mx-(--space-1) flex min-h-0 flex-1 flex-col gap-(--space-4) overflow-y-auto px-(--space-1)">
            {state.phase === 'idle' ? (
              <>
                <DialogPrimitive.Description className="text-(--color-text-secondary) [font:var(--font-body)]">
                  Ask anything about this issue. Answers use its evidence and
                  say when there isn’t enough.
                </DialogPrimitive.Description>
                <section aria-labelledby="issue-ask-suggested">
                  <h3
                    id="issue-ask-suggested"
                    className="pb-(--space-1) text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]"
                  >
                    Suggested for this issue
                  </h3>
                  <ul>
                    {questions.map((question) => (
                      <li
                        key={question}
                        className="border-t border-(--color-border-subtle)"
                      >
                        <button
                          type="button"
                          onClick={() => ask(question)}
                          className="flex min-h-(--space-12) w-full items-center gap-(--space-3) rounded-(--radius-sm) py-(--space-3) text-left text-(--color-text-primary) [font:var(--font-body)] hover:text-(--color-brand-accent) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
                        >
                          <MessageSquare
                            size={16}
                            aria-hidden="true"
                            className="shrink-0 text-(--color-brand-accent)"
                          />
                          <span className="font-medium">{question}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            ) : (
              <>
                <DialogPrimitive.Description className="rounded-(--radius-md) bg-(--color-surface-base) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
                  Using this issue ·{' '}
                  {evidenceFacts === 0
                    ? 'no evidence values recorded'
                    : `${evidenceFacts} evidence ${evidenceFacts === 1 ? 'value' : 'values'}`}{' '}
                  · {organizationName}’s data
                </DialogPrimitive.Description>
                <p className="max-w-[85%] self-end rounded-(--radius-lg) bg-(--color-brand-tint-medium) px-(--space-3) py-(--space-2) break-words text-(--color-text-primary) [font:var(--font-body)]">
                  <span className="sr-only">You asked: </span>
                  {state.question}
                </p>
                {state.phase === 'working' && <Working />}
                {state.phase === 'answered' && (
                  <AnswerView
                    variant="panel"
                    issueId={issueId}
                    question={state.question}
                    askedAt={state.askedAt}
                    answer={state.answer}
                    interactionId={state.interactionId}
                    organizationName={organizationName}
                    onAsk={ask}
                  />
                )}
                {state.phase === 'failed' && (
                  <Alert
                    tone={state.retry ? 'critical' : 'high'}
                    action={
                      state.retry ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => ask(state.question)}
                        >
                          Try again
                        </Button>
                      ) : undefined
                    }
                  >
                    {state.message}
                  </Alert>
                )}
              </>
            )}
          </div>

          <div className="flex flex-col gap-(--space-3)">
            <Composer
              id="issue-ask-question"
              placeholder="Ask about this issue"
              disabled={busy}
              autoFocus
              onSubmit={ask}
            />
            <p className={CAPTION}>
              Uses this issue’s evidence and {organizationName}’s data — nothing
              from other organizations.
            </p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
