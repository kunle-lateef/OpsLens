'use client';

import { useRef, useState, type ReactNode } from 'react';

import { AnswerView, PILL } from '@/components/assistant/AnswerView';
import { Button } from '@/components/ui/Button';
import { Send } from '@/components/ui/icons';
import type { AssistantResponse, StoredAnswer } from '@/lib/assistant';
import { cn } from '@/lib/cn';
import { MAX_QUESTION_LENGTH } from '@/lib/validators/assistant';

type State =
  | { phase: 'idle' }
  | { phase: 'working'; question: string }
  | {
      phase: 'answered';
      question: string;
      askedAt: string;
      answer: StoredAnswer;
      interactionId: string | null;
    }
  | {
      phase: 'failed';
      question: string;
      message: string;
      /** Rate limits aren't retried; everything else offers Try again. */
      retry: boolean;
    };

const UNREACHABLE = 'We couldn’t reach the AI Assistant. Please try again.';

function timeNow() {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function Composer({
  placeholder,
  initialValue,
  disabled,
  autoFocus,
  onSubmit,
}: {
  placeholder: string;
  initialValue?: string;
  disabled: boolean;
  autoFocus?: boolean;
  onSubmit: (question: string) => void;
}) {
  const [value, setValue] = useState(initialValue ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);

  function submit() {
    const question = value.trim();
    if (!question || disabled) return;
    onSubmit(question);
    setValue('');
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex min-h-(--space-14) w-full items-center gap-(--space-3) rounded-(--radius-lg) border border-(--color-border-control) bg-(--color-surface-elevated) py-(--space-2) pr-(--space-2) pl-(--space-4) focus-within:ring-2 focus-within:ring-(--color-focus-ring)"
    >
      <label htmlFor="ask-question" className="sr-only">
        Your question
      </label>
      <textarea
        ref={ref}
        id="ask-question"
        rows={1}
        value={value}
        maxLength={MAX_QUESTION_LENGTH}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(event) => {
          setValue(event.target.value);
          const el = event.target;
          el.style.height = 'auto';
          el.style.height = `${el.scrollHeight}px`;
          // Scroll only once the text outgrows the max height — a wrapped
          // placeholder on a narrow screen shouldn't show a scrollbar.
          el.style.overflowY =
            el.scrollHeight > el.clientHeight ? 'auto' : 'hidden';
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        className="max-h-(--space-40) min-w-0 flex-1 resize-none overflow-hidden bg-transparent text-(--color-text-primary) [font:var(--font-body)] placeholder:text-(--color-text-tertiary) focus:outline-none"
      />
      <button
        type="submit"
        aria-label="Ask"
        disabled={disabled || value.trim() === ''}
        className="inline-flex size-(--space-10) shrink-0 items-center justify-center rounded-(--radius-md) bg-(--color-brand-solid) text-white hover:bg-(--color-brand-solid-hover) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50"
      >
        <Send size={18} aria-hidden="true" />
      </button>
    </form>
  );
}

function Working({ question }: { question: string }) {
  return (
    <div className="flex flex-col gap-(--space-3)" aria-busy="true">
      <h1 className="break-words text-(--color-text-primary) [font:var(--font-h1)]">
        {question}
      </h1>
      <p
        role="status"
        className="flex items-center gap-(--space-2) text-(--color-text-secondary) [font:var(--font-body)]"
      >
        <span aria-hidden="true" className="flex gap-(--space-1)">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-(--space-1-5) animate-pulse rounded-full bg-(--color-text-tertiary) motion-reduce:animate-none"
              style={{ animationDelay: `${dot * 150}ms` }}
            />
          ))}
        </span>
        Thinking…
      </p>
      <div
        aria-hidden="true"
        className="flex flex-col gap-(--space-3) pt-(--space-1)"
      >
        <span className="h-(--space-3) w-full max-w-140 rounded-(--radius-sm) bg-(--color-border-subtle)" />
        <span className="h-(--space-3) w-4/5 max-w-112 rounded-(--radius-sm) bg-(--color-border-subtle)" />
        <span className="h-(--space-3) w-3/5 max-w-84 rounded-(--radius-sm) bg-(--color-border-subtle)" />
      </div>
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        The answer is checked against your data before it’s shown, so it appears
        all at once.
      </p>
    </div>
  );
}

function Alert({
  tone,
  children,
  action,
}: {
  tone: 'high' | 'critical';
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center gap-(--space-3) rounded-(--radius-md) border-l-3 bg-(--color-surface-elevated) px-(--space-4) py-(--space-3)',
        tone === 'high' ? 'border-(--color-high)' : 'border-(--color-critical)',
      )}
    >
      <p className="min-w-0 flex-1 text-(--color-text-primary) [font:var(--font-body-emphasis)]">
        {children}
      </p>
      {action}
    </div>
  );
}

/**
 * The Ask page (Figma "Assistant — Ask, start", 279:15, and "Answer",
 * 69:623). One question at a time: each is answered on its own, because
 * the assistant doesn't carry earlier answers into the next one.
 */
export function AskView({
  organizationName,
  starterQuestions,
  initialQuestion,
  coverage,
}: {
  organizationName: string;
  starterQuestions: string[];
  /** ?seed= from "Ask about this" links — pre-filled, never auto-sent. */
  initialQuestion?: string;
  /** The "What OpsLens can answer from" list, rendered on the server. */
  coverage: ReactNode;
}) {
  const [state, setState] = useState<State>({ phase: 'idle' });
  const busy = state.phase === 'working';

  async function ask(question: string) {
    setState({ phase: 'working', question });
    let body: AssistantResponse | null = null;
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      body = (await response
        .json()
        .catch(() => null)) as AssistantResponse | null;
    } catch {
      body = null;
    }

    if (!body) {
      setState({
        phase: 'failed',
        question,
        message: UNREACHABLE,
        retry: true,
      });
    } else if (!body.ok) {
      setState({
        phase: 'failed',
        question,
        message: body.error.message,
        retry: body.error.code !== 'RATE_LIMITED',
      });
    } else {
      setState({
        phase: 'answered',
        question,
        askedAt: timeNow(),
        answer: body.data.answer,
        interactionId: body.data.interactionId,
      });
    }
  }

  const footnote = (
    <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
      {state.phase === 'idle'
        ? `Answers use only ${organizationName}’s imported data. Each one shows its evidence and how sure OpsLens is — and says so when there isn’t enough to answer.`
        : 'Each question is answered on its own — OpsLens doesn’t carry over earlier answers.'}
    </p>
  );

  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-180 flex-col gap-(--space-6)',
        state.phase === 'idle' ? 'pt-(--space-8)' : 'pt-(--space-2)',
      )}
    >
      {state.phase === 'idle' && (
        <>
          <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
            Ask about your operations
          </h1>
          <Composer
            placeholder="Ask about orders, deliveries, stock, invoices or complaints"
            initialValue={initialQuestion}
            autoFocus={Boolean(initialQuestion)}
            disabled={busy}
            onSubmit={ask}
          />
          {starterQuestions.length > 0 && (
            <div className="flex flex-wrap gap-(--space-2)">
              {starterQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => ask(question)}
                  className={PILL}
                >
                  {question}
                </button>
              ))}
            </div>
          )}
          {coverage}
          {footnote}
        </>
      )}

      {state.phase === 'working' && <Working question={state.question} />}

      {state.phase === 'answered' && (
        <AnswerView
          question={state.question}
          askedAt={state.askedAt}
          answer={state.answer}
          interactionId={state.interactionId}
          organizationName={organizationName}
          onAsk={ask}
        />
      )}

      {state.phase === 'failed' && (
        <div className="flex flex-col gap-(--space-3)">
          <h1 className="break-words text-(--color-text-primary) [font:var(--font-h1)]">
            {state.question}
          </h1>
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
        </div>
      )}

      {state.phase !== 'idle' && (
        <>
          <Composer
            placeholder="Ask another question"
            disabled={busy}
            onSubmit={ask}
          />
          {footnote}
        </>
      )}
    </div>
  );
}
