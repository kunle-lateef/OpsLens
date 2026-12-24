import { z } from 'zod';

import { CAUSE_ANSWERS, CAUSE_NOTE_MAX } from '@/lib/cause-feedback';

export const submitFeedbackSchema = z.object({
  targetType: z.literal('AIInteraction'),
  targetId: z.string().min(1),
  type: z.enum(['Helpful', 'NotHelpful', 'Incorrect', 'MissingContext']),
  comment: z.string().trim().max(1000).optional(),
});

/** An answer about an issue's likely cause, with an optional note. */
export const submitCauseFeedbackSchema = z.object({
  issueId: z.string().min(1).max(64),
  answer: z.enum(CAUSE_ANSWERS),
  note: z.string().trim().max(CAUSE_NOTE_MAX).optional(),
});
