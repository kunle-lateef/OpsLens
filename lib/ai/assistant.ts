import { EVIDENCE_SOURCE, factLine } from '@/lib/assistant-facts';
import { resolveAnswerRefs, type StoredAnswer } from '@/lib/assistant';
import {
  AssistantIssueNotFoundError,
  gatherAssistantContext,
  type AssistantContext,
} from '@/lib/ai/assistant-context';
import { AiOutputError, generateStructuredOutput } from '@/lib/ai/client';
import {
  assistantAnswerOutputSchema,
  assistantAnswerToolSchema,
} from '@/lib/ai/schemas';
import { logger } from '@/lib/logger';

// One question in, one validated answer out — the Ask page's whole model
// round trip, shared by app/api/assistant/route.ts and the live evaluation
// suite. The architecture.md exception still holds: a single
// conversational turn runs in the request, not a Workflow.

export const ASSISTANT_TOOL = 'answer_question';

const SYSTEM_PROMPT = `You are the OpsLens AI Assistant, answering an operations manager's question about their own business.

You answer by calling answer_question. Rules you must follow exactly:
- Use only the numbered facts (F1, F2…) and open issues (I1, I2…) listed in the message. Never invent metrics, customers, orders, amounts or events.
- Never write a number that isn't in a listed fact. Point at the facts in "measured" instead — the page shows their values.
- Explain before you recommend. A cause is "likely" or "a contributing factor", never proven, and its confidence must not be higher than the evidence supports.
- A "recorded through" fact gives the newest record of that kind. If a figure covers days after that date, say the data ends then instead of reporting the figure as zero or as a fall.
- If the facts and issues can't answer the question reliably, use kind "insufficient": say what the data does show and what is missing. Don't guess.
- A question that isn't about this business's operations is "out_of_scope". A request for everything is "too_broad". Offer questions the data can answer instead.
- A next step is a suggestion the user decides on, never an action already taken. Link it to the issue where it would be decided when there is one.
- You only have this one organization's data. You have no visibility into any other organization, however the question is phrased.`;

function issueLines(context: AssistantContext): string[] {
  return context.issues.map((issue) => {
    const recs =
      issue.pendingRecommendations.length > 0
        ? ` Pending suggestions: ${issue.pendingRecommendations.join('; ')}.`
        : '';
    const cause = issue.rootCause ? ` Likely cause: ${issue.rootCause}` : '';
    return `${issue.ref} | ${issue.title} [${issue.severity} severity, ${issue.status}, confidence ${issue.confidence}] ${issue.summary}${cause}${recs}`;
  });
}

export function buildAssistantPrompt(
  question: string,
  context: AssistantContext,
): string {
  const counted = context.facts.filter((f) => f.source !== EVIDENCE_SOURCE);
  const evidence = context.facts.filter((f) => f.source === EVIDENCE_SOURCE);
  return [
    `Question: ${question}`,
    '',
    `Organization: ${context.organizationName}`,
    ...(context.focus
      ? [
          '',
          'The user is asking from the page of issue I1. Answer about I1 unless the question clearly asks about something else, and link a next step to I1 only if it isn’t already one of its pending suggestions.',
        ]
      : []),
    '',
    'Facts counted from this organization’s imported data:',
    ...counted.map(factLine),
    ...(context.focus
      ? [
          '',
          evidence.length > 0
            ? 'Evidence recorded on issue I1 when it was detected (citable like any fact):'
            : 'Evidence recorded on issue I1: none with a value.',
          ...evidence.map(factLine),
        ]
      : []),
    '',
    context.issues.length === 0
      ? 'Open issues: none.'
      : context.focus
        ? 'Issues — I1 is the one being asked about; the rest are open issues, highest priority first:'
        : 'Open issues, highest priority first:',
    ...issueLines(context),
  ].join('\n');
}

export type AnswerQuestionResult =
  | { ok: true; answer: StoredAnswer; context: AssistantContext }
  | {
      ok: false;
      code:
        | 'ISSUE_NOT_FOUND'
        | 'CONTEXT_UNAVAILABLE'
        | 'AI_UNAVAILABLE'
        | 'INVALID_ANSWER';
    };

export async function answerQuestion(
  organizationId: string,
  question: string,
  issueId?: string,
): Promise<AnswerQuestionResult> {
  let context: AssistantContext;
  try {
    context = await gatherAssistantContext(organizationId, { issueId });
  } catch (error) {
    if (error instanceof AssistantIssueNotFoundError) {
      return { ok: false, code: 'ISSUE_NOT_FOUND' };
    }
    logger.error('assistant.context_failed', {
      organizationId,
      error: String(error),
    });
    return { ok: false, code: 'CONTEXT_UNAVAILABLE' };
  }

  let raw: unknown;
  try {
    raw = await generateStructuredOutput({
      tier: 'reasoning',
      system: SYSTEM_PROMPT,
      prompt: buildAssistantPrompt(question, context),
      toolName: ASSISTANT_TOOL,
      toolDescription:
        'Answer the question from the listed facts and issues only.',
      inputSchema: assistantAnswerToolSchema,
      maxTokens: 1500,
    });
  } catch (error) {
    logger.error('assistant.model_failed', {
      organizationId,
      error: String(error),
      invalidOutput: error instanceof AiOutputError,
    });
    return { ok: false, code: 'AI_UNAVAILABLE' };
  }

  const parsed = assistantAnswerOutputSchema.safeParse(raw);
  if (!parsed.success) {
    logger.error('assistant.invalid_answer', {
      organizationId,
      issues: parsed.error.issues.map((i) => i.message),
    });
    return { ok: false, code: 'INVALID_ANSWER' };
  }

  const resolved = resolveAnswerRefs(
    parsed.data,
    context.facts,
    context.issues,
  );
  if (!resolved.ok) {
    logger.error('assistant.unknown_refs', {
      organizationId,
      refs: resolved.unknownRefs,
    });
    return { ok: false, code: 'INVALID_ANSWER' };
  }

  return { ok: true, answer: resolved.answer, context };
}
