import { z } from 'zod';

export const MAX_QUESTION_LENGTH = 1000;

export const assistantQuestionSchema = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  /** Set by the Ask panel on Issue Detail. Ownership is checked on the server. */
  issueId: z.string().trim().min(1).max(64).optional(),
});
