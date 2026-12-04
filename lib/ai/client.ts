import Anthropic from '@anthropic-ai/sdk';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { isAiMockModeEnabled, getMockStructuredOutput } from '@/lib/ai/mock';

// Claude API wrapper — see architecture.md's Directory Layout and its
// Claude API rationale bullet: one client wrapper is one place to reason
// about prompt-injection and data-boundary risk, instead of several.
const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

export type ModelTier = 'reasoning' | 'fast';

// Stage-to-model mapping is configured here and is the developer's call to
// change as models improve or costs shift — see architecture.md's AI
// Processing section ("Model tier guidance... is relative, not a fixed
// model identifier"). Insight detection and root-cause explanation use the
// reasoning tier (most prone to false confidence if under-powered);
// recommendation generation uses the fast tier (mostly synthesis).
const MODEL_BY_TIER: Record<ModelTier, string> = {
  reasoning: 'claude-sonnet-5',
  fast: 'claude-haiku-4-5-20251001',
};

export class AiOutputError extends Error {}

/**
 * Forces Claude to return exactly the shape described by `inputSchema` via
 * tool_choice, then hands back the raw (unknown) tool input. The caller is
 * responsible for validating it against the matching Zod schema in
 * lib/ai/schemas.ts before persisting anything — this function only talks
 * to the model, it doesn't establish trust on its own. See security.md's
 * "AI output is never persisted unvalidated."
 */
export async function generateStructuredOutput(options: {
  tier: ModelTier;
  system: string;
  prompt: string;
  toolName: string;
  toolDescription: string;
  inputSchema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<unknown> {
  if (isAiMockModeEnabled()) {
    logger.warn('ai.mock_mode.structured_output', {
      toolName: options.toolName,
    });
    return getMockStructuredOutput(options.toolName, options.prompt);
  }

  const response = await anthropic.messages.create({
    model: MODEL_BY_TIER[options.tier],
    max_tokens: options.maxTokens ?? 4096,
    system: options.system,
    messages: [{ role: 'user', content: options.prompt }],
    tools: [
      {
        name: options.toolName,
        description: options.toolDescription,
        input_schema: options.inputSchema as Anthropic.Tool.InputSchema,
      },
    ],
    tool_choice: { type: 'tool', name: options.toolName },
  });

  const toolUse = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
  );

  if (!toolUse) {
    logger.error('ai.no_tool_use', {
      toolName: options.toolName,
      stopReason: response.stop_reason,
    });
    throw new AiOutputError(
      'Claude did not return the expected structured output.',
    );
  }

  return toolUse.input;
}
