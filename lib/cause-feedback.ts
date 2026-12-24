// Feedback on an issue's likely cause (Figma "Issue Detail — Cause feedback
// states", 370:5072). Client-safe: no database access. Feedback is recorded
// and shown to the team; nothing reads it back into the cause, confidence,
// priority, status or a later analysis.

import type { FeedbackType } from '@prisma/client';

export const CAUSE_ANSWERS = [
  'Helpful',
  'Incorrect',
  'MissingContext',
] as const;
export type CauseAnswer = (typeof CAUSE_ANSWERS)[number];

export const CAUSE_NOTE_MAX = 1000;

/** The button, how a teammate's answer reads, and its Activity sentence. */
export const CAUSE_ANSWER_TEXT: Record<
  CauseAnswer,
  { label: string; said: string; activity: string }
> = {
  Helpful: {
    label: 'Looks right',
    said: 'this looks right',
    activity: 'said the likely cause looks right',
  },
  Incorrect: {
    label: 'Wrong cause',
    said: 'wrong cause',
    activity: 'said the likely cause is wrong',
  },
  MissingContext: {
    label: 'Something’s missing',
    said: 'something’s missing',
    activity: 'said the likely cause is missing something',
  },
};

export function isCauseAnswer(
  value: FeedbackType | string | null | undefined,
): value is CauseAnswer {
  return (CAUSE_ANSWERS as readonly unknown[]).includes(value);
}

/**
 * One row per person per cause. The table has no unique constraint for
 * this, so the row's id carries it: a double click updates the same row.
 */
export function causeFeedbackId(insightId: string, userId: string): string {
  return `cause_${insightId}_${userId}`;
}

type Recorded = { answer?: unknown; note?: unknown } | null;

/** What an 'issue.cause_feedback' audit entry did, after the person's name. */
export function describeCauseFeedback(
  previousValue: unknown,
  newValue: unknown,
): string {
  const before = previousValue as Recorded;
  const after = newValue as Recorded;
  const answer = typeof after?.answer === 'string' ? after.answer : null;
  if (!isCauseAnswer(answer)) return 'gave feedback on the likely cause';
  if (before?.answer === answer) {
    if (!after?.note) return 'removed their note on the likely cause';
    return before.note
      ? 'edited their note on the likely cause'
      : 'added a note on the likely cause';
  }
  return CAUSE_ANSWER_TEXT[answer].activity;
}
