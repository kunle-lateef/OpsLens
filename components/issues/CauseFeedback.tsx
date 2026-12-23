'use client';

import { useOptimistic, useState, useTransition } from 'react';

import { submitCauseFeedback } from '@/app/(dashboard)/issues/actions';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  CAUSE_ANSWERS,
  CAUSE_ANSWER_TEXT,
  CAUSE_NOTE_MAX,
  type CauseAnswer,
} from '@/lib/cause-feedback';
import { cn } from '@/lib/cn';

export type CauseFeedbackEntry = {
  id: string;
  name: string;
  isYou: boolean;
  answer: CauseAnswer;
  note: string | null;
  /** "today, 11:40" */
  when: string;
};

const CAPTION = 'text-(--color-text-tertiary) [font:var(--font-caption)]';

/**
 * "Does this explanation look right?" under an issue's likely cause (Figma
 * 370:5063 and 370:5072; phone 370:5641). The answer saves on the first
 * click; a note is optional for the two answers that disagree. Everyone in
 * the workspace can answer and sees who said what.
 */
export function CauseFeedback({
  issueId,
  entries,
}: {
  issueId: string;
  entries: CauseFeedbackEntry[];
}) {
  const mine = entries.find((entry) => entry.isYou) ?? null;
  const [answer, setAnswer] = useOptimistic(mine?.answer ?? null);
  const [pending, startTransition] = useTransition();
  const [noteOpen, setNoteOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function save(next: CauseAnswer, note: string | null, savingNote: boolean) {
    if (pending) return;
    setError(null);
    setStatus(null);
    startTransition(async () => {
      setAnswer(next);
      const result = await submitCauseFeedback({
        issueId,
        answer: next,
        note: note || undefined,
      });
      // State set after an await needs its own transition to stay in step
      // with the refreshed answers.
      startTransition(() => {
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        if (savingNote) {
          setNoteOpen(false);
          setStatus(note ? 'Note saved.' : 'Note removed.');
        } else {
          setNoteOpen(next !== 'Helpful' && !note);
          setDraft('');
          setStatus('Thanks, noted. You can change your answer.');
        }
      });
    });
  }

  function choose(next: CauseAnswer) {
    if (next === answer) return;
    // A note explains a disagreement, so it carries between those two
    // answers and is dropped when the cause looks right after all.
    save(next, next === 'Helpful' ? null : (mine?.note ?? null), false);
  }

  const canNote = answer !== null && answer !== 'Helpful';
  // Your own answer is already the pressed button, so it joins the list only
  // for its note, and comes first.
  const shown = [
    ...(mine?.note && !noteOpen ? [mine] : []),
    ...entries.filter((entry) => !entry.isYou),
  ];
  const noteButton = canNote && !noteOpen && mine && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-ml-(--space-3) min-h-(--space-11) self-start sm:min-h-0"
      onClick={() => {
        setDraft(mine.note ?? '');
        setStatus(null);
        setNoteOpen(true);
      }}
    >
      {mine.note ? 'Edit your note' : 'Add a note'}
    </Button>
  );

  return (
    <div className="flex flex-col gap-(--space-3) border-t border-(--color-border-subtle) pt-(--space-4)">
      <div className="flex flex-wrap items-center gap-(--space-2)">
        <p id="cause-feedback" className={cn(CAPTION, 'w-full sm:w-auto')}>
          Does this explanation look right?
        </p>
        <div
          role="group"
          aria-labelledby="cause-feedback"
          className="flex flex-wrap gap-(--space-2)"
        >
          {CAUSE_ANSWERS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={answer === value}
              aria-disabled={pending || undefined}
              onClick={() => choose(value)}
              className={cn(
                'inline-flex min-h-(--space-11) items-center rounded-(--radius-full) border border-(--color-border-control) px-(--space-3) text-(--color-text-secondary) [font:var(--font-label-md)] hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none sm:min-h-(--space-8)',
                answer === value &&
                  'border-(--color-border-selected) bg-(--color-brand-tint-medium) text-(--color-text-primary)',
              )}
            >
              {CAUSE_ANSWER_TEXT[value].label}
            </button>
          ))}
        </div>
      </div>

      {canNote && noteOpen && (
        <form
          className="flex flex-col gap-(--space-3)"
          onSubmit={(event) => {
            event.preventDefault();
            save(answer, draft.trim(), true);
          }}
        >
          <Input
            label={
              answer === 'Incorrect'
                ? 'What do you think the cause is? (optional)'
                : 'What’s missing? (optional)'
            }
            value={draft}
            maxLength={CAUSE_NOTE_MAX}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-(--space-3)">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              className="min-h-(--space-11) sm:min-h-0"
              pending={pending}
              pendingLabel="Saving…"
              disabled={!draft.trim() && !mine?.note}
            >
              {mine?.note ? 'Save note' : 'Add note'}
            </Button>
            <p className={CAPTION}>Your team will see this.</p>
          </div>
        </form>
      )}

      <p
        role="status"
        className={cn(CAPTION, (!status || noteOpen) && 'sr-only')}
      >
        {status}
      </p>
      {error && (
        <p
          role="alert"
          className="text-(--color-critical) [font:var(--font-caption)]"
        >
          {error}
        </p>
      )}

      {!mine?.note && noteButton}
      {shown.length > 0 && (
        <ul className="flex flex-col gap-(--space-3)">
          {shown.map((entry) => (
            <li key={entry.id} className="flex flex-col gap-(--space-1)">
              <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
                {entry.isYou ? 'You' : entry.name} said{' '}
                {CAUSE_ANSWER_TEXT[entry.answer].said} · {entry.when}
              </p>
              {entry.note && (
                <p className="[overflow-wrap:anywhere] text-(--color-text-primary) [font:var(--font-body)]">
                  “{entry.note}”
                </p>
              )}
              {entry.isYou && noteButton}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
