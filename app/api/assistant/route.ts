import type { Prisma } from '@prisma/client';

import { answerQuestion } from '@/lib/ai/assistant';
import { isAiMockModeEnabled } from '@/lib/ai/mock';
import { track } from '@/lib/analytics';
import { answerPlainText, type AssistantResponse } from '@/lib/assistant';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { assistantQuestionSchema } from '@/lib/validators/assistant';

// The AI Assistant's endpoint — architecture.md's one documented exception
// to "AI calls go through a Workflow": a single conversational turn, run in
// the request. The answer is structured and validated (lib/ai/assistant.ts)
// before it is persisted or returned; an answer that fails validation is
// never shown, in part or in full.

function fail(status: number, code: string, message: string) {
  return Response.json(
    { ok: false, error: { code, message } } satisfies AssistantResponse,
    { status },
  );
}

const FAILURE: Record<
  | 'ISSUE_NOT_FOUND'
  | 'CONTEXT_UNAVAILABLE'
  | 'AI_UNAVAILABLE'
  | 'INVALID_ANSWER',
  [number, string]
> = {
  ISSUE_NOT_FOUND: [404, 'This issue couldn’t be found.'],
  CONTEXT_UNAVAILABLE: [
    500,
    'Couldn’t load your operational data. Please try again.',
  ],
  AI_UNAVAILABLE: [
    502,
    'We couldn’t reach the AI Assistant. Please try again.',
  ],
  INVALID_ANSWER: [
    502,
    'OpsLens couldn’t check this answer against your data, so it isn’t shown. Try asking again, or rephrase the question.',
  ],
};

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.user) {
    return fail(401, 'UNAUTHENTICATED', 'Sign in required.');
  }
  const { organizationId, id: userId } = session.user;

  const limit = await rateLimit(
    `assistant:${organizationId}:${userId}`,
    20,
    60_000,
  );
  if (!limit.allowed) {
    return fail(
      429,
      'RATE_LIMITED',
      'Too many questions. Try again in a minute.',
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = assistantQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, 'INVALID_INPUT', 'Please ask a question.');
  }
  const { question, issueId } = parsed.data;

  track('ai_question_submitted', { organizationId, userId });

  const result = await answerQuestion(organizationId, question, issueId);
  if (!result.ok) {
    const [status, message] = FAILURE[result.code];
    return fail(status, result.code, message);
  }

  // Persisted before it's returned, so feedback can attach to it. The
  // structured answer lives in `sources`; `answer` keeps a plain-text copy
  // for the audit trail (see db-migration-runner/SKILL.md's AIInteraction).
  let interactionId: string | null = null;
  try {
    const interaction = await db.aIInteraction.create({
      data: {
        organizationId,
        userId,
        question,
        answer: answerPlainText(result.answer),
        model: isAiMockModeEnabled() ? 'mock-local' : 'claude-sonnet-5',
        context: issueId ? { issueId } : undefined,
        sources: {
          answer: result.answer,
          factCount: result.context.facts.length,
          issueCount: result.context.issues.length,
        } as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    interactionId = interaction.id;
    track('ai_answer_viewed', { organizationId, userId });
  } catch (error) {
    logger.error('assistant.persist_failed', {
      organizationId,
      error: String(error),
    });
  }

  return Response.json(
    {
      ok: true,
      data: { interactionId, answer: result.answer },
    } satisfies AssistantResponse,
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
