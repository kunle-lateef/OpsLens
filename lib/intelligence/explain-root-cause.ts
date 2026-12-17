import { db } from '@/lib/db';
import { generateStructuredOutput } from '@/lib/ai/client';
import { rootCauseOutputSchema, rootCauseToolSchema } from '@/lib/ai/schemas';
import { eventRefs, resolveRowRefs } from '@/lib/evidence-refs';
import { logger } from '@/lib/logger';

const WINDOW_DAYS = 30;
const EVENT_LIMIT = 200;

// AI Processing stage 2 — see architecture.md's AI Processing table.
const SYSTEM_PROMPT = `You explain the likely root cause behind an already-detected operational insight for OpsLens.

Rules:
- Only use the evidence provided. Never invent contributing factors not supported by it.
- Use hedged language only: "likely," "contributing factor," "correlated," "possible explanation." Never assert proven causation from correlation.
- If the evidence doesn't support a clear explanation, say so plainly rather than guessing.
- Each listed event has a ref (E1, E2…). In each factor's recordRefs, list the refs of the events that factor rests on, and only those. Use [] when it rests on none. Never use a ref that is not listed; an unlisted ref rejects the explanation.`;

/**
 * For an Insight that clears the confidence bar, constructs a
 * contributing-factor narrative and attaches it — see architecture.md's AI
 * Processing table. Each contributing factor becomes its own Evidence row
 * (sourceType: 'contributing_factor') so a future CausalChain visualization
 * has real rows to link each node back to — see design-system.md.
 */
export async function explainRootCause(insightId: string): Promise<void> {
  const insight = await db.insight.findUniqueOrThrow({
    where: { id: insightId },
    include: { evidence: true },
  });

  if (insight.confidence === 'InsufficientEvidence') return;

  // The same window detection reads, so a factor can cite a record the
  // detected evidence didn't (a warehouse backlog behind a delivery delay).
  const since = new Date(
    insight.detectedAt.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  const events = await db.operationalEvent.findMany({
    where: {
      organizationId: insight.organizationId,
      timestamp: { gte: since, lte: insight.detectedAt },
    },
    orderBy: { timestamp: 'desc' },
    take: EVENT_LIMIT,
  });
  // Ids stay on the server; the model only ever sees E-refs.
  const refs = eventRefs(events.map((e) => e.id));

  const prompt = `Insight: ${insight.title}
Summary: ${insight.summary}
Severity: ${insight.severity}
Confidence: ${insight.confidence}

Supporting evidence:
${JSON.stringify(
  insight.evidence.map((e) => ({
    sourceType: e.sourceType,
    description: e.description,
    metricValue: e.metricValue,
    comparisonValue: e.comparisonValue,
    period: e.period,
  })),
)}

Operational events in the same period (most recent first), each with its ref:
${JSON.stringify(
  events.map((e, i) => ({
    ref: `E${i + 1}`,
    type: e.type,
    entityType: e.entityType,
    severity: e.severity,
    value: e.value,
    timestamp: e.timestamp,
  })),
)}

Explain the likely contributing factors behind this insight.`;

  let output: unknown;
  try {
    output = await generateStructuredOutput({
      tier: 'reasoning',
      system: SYSTEM_PROMPT,
      prompt,
      toolName: 'report_root_cause',
      toolDescription:
        'Report the likely root cause and contributing factors for this insight.',
      inputSchema: rootCauseToolSchema,
    });
  } catch (error) {
    logger.error('explain_root_cause.ai_call_failed', {
      insightId,
      error: String(error),
    });
    return;
  }

  const parsed = rootCauseOutputSchema.safeParse(output);
  if (!parsed.success) {
    logger.error('explain_root_cause.invalid_output', {
      insightId,
      issues: parsed.error.issues,
    });
    return;
  }

  const resolved = resolveRowRefs(parsed.data.contributingFactors, refs);
  if (!resolved.ok) {
    logger.error('explain_root_cause.unknown_record_refs', {
      insightId,
      unknownRefs: resolved.unknown,
    });
    return;
  }

  await db.$transaction([
    db.insight.update({
      where: { id: insightId },
      data: { rootCauseNarrative: parsed.data.rootCauseNarrative },
    }),
    ...parsed.data.contributingFactors.map((factor, i) =>
      db.evidence.create({
        data: {
          insightId,
          sourceType: 'contributing_factor',
          description: factor.description,
          relevanceScore: factor.relevanceScore,
          recordsChecked: true,
          records: {
            create: resolved.ids[i].map((operationalEventId) => ({
              operationalEventId,
            })),
          },
        },
      }),
    ),
  ]);
}
