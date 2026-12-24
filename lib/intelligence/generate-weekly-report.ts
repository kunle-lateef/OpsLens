import { db } from '@/lib/db';
import { generateStructuredOutput } from '@/lib/ai/client';
import { weeklyMemoToolSchema } from '@/lib/ai/schemas';
import {
  departmentForInsightType,
  sortIssues,
  toFeedIssue,
  FEED_ISSUE_SELECT,
} from '@/lib/issues-feed';
import { logger } from '@/lib/logger';
import {
  formatReportPeriod,
  issueRefs,
  resolveMemoRefs,
  weeklyMemoOutputSchema,
} from '@/lib/reports';

// Weekly AI Operations Report — see the master spec's section 24, written
// as the weekly memo (Figma "Reports — Weekly memo", 71:3123). Not one of
// architecture.md's three numbered AI Processing stages, but the same trust
// rules apply: grounded only in this organization's data, facts kept apart
// from estimates, and nothing stored until it passes validation. The model
// may cite an issue only by a ref from the list it's given; any other ref
// rejects the report (lib/reports.ts's resolveMemoRefs).
const SYSTEM_PROMPT = `You write a short weekly operations memo for OpsLens, an operational intelligence platform. The reader is an operations manager who wants to know what happened, what to watch, and what to decide.

Rules you must follow exactly:
- Only use the data provided below. Never invent metrics, customers, suppliers, orders, purchase orders or events.
- headline, summary, wentWrong and wentWell describe what actually happened this week. Do not speculate in them.
- worthWatching is for signals that are not yet confirmed, usually issues listed with Low confidence or InsufficientEvidence. Say plainly that they are not confirmed.
- estimates is the one place you may look ahead. Hedge every estimate ("may", "could") and base each on one listed issue.
- recommendations are suggestions for the user to decide on in the issue, never decisions already made.
- When an item is about a listed issue, set issueRef to that issue's ref exactly as listed (for example "I2"). Use null when it is about none of them. Never use a ref that is not listed.
- Do not state confidence levels yourself; the page shows each issue's recorded confidence.
- If a section has nothing genuinely notable, return an empty array rather than filling it.
- Write plainly: short sentences, everyday words, no exclamation marks.`;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const ISSUE_LIMIT = 15;

type EventCount = { type: string; severity: string | null; _count: number };

function describeCounts(rows: EventCount[]): string {
  if (rows.length === 0) return 'none';
  return rows
    .map(
      (row) => `${row.type} (${row.severity ?? 'no severity'}): ${row._count}`,
    )
    .join('\n');
}

/**
 * Writes a weekly report. `period` defaults to the 7 days ending now;
 * Reports passes an earlier week when the last 7 days have no records, so
 * a workspace whose data stopped can still get a report on its last week
 * with data (UX audit item 4).
 */
export async function generateWeeklyReport(
  organizationId: string,
  userId: string | null,
  period?: { start: Date; end: Date },
): Promise<string> {
  const periodEnd = period?.end ?? new Date();
  const periodStart = period?.start ?? new Date(periodEnd.getTime() - WEEK_MS);
  const previousPeriodStart = new Date(periodStart.getTime() - WEEK_MS);

  const countEvents = (gte: Date, lt: Date) =>
    db.operationalEvent.groupBy({
      by: ['type', 'severity'],
      where: { organizationId, timestamp: { gte, lt } },
      _count: true,
    });

  const [thisWeek, lastWeek, issueRows, organization] = await Promise.all([
    countEvents(periodStart, periodEnd),
    countEvents(previousPeriodStart, periodStart),
    db.issue.findMany({
      where: {
        organizationId,
        OR: [
          { status: { notIn: ['Resolved', 'Dismissed'] } },
          { detectedAt: { gte: periodStart, lt: periodEnd } },
          { resolvedAt: { gte: periodStart, lt: periodEnd } },
        ],
      },
      select: { ...FEED_ISSUE_SELECT, description: true },
    }),
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { healthScore: true, timezone: true },
    }),
  ]);

  // Highest priority first, so the cap keeps the issues that matter most.
  const ranked = sortIssues(issueRows.map(toFeedIssue), 'priority').slice(
    0,
    ISSUE_LIMIT,
  );
  const refs = issueRefs(ranked.map((issue) => issue.id));
  const description = new Map(issueRows.map((r) => [r.id, r.description]));
  const issueLines = [...refs.entries()].map(([ref, id]) => {
    const issue = ranked.find((i) => i.id === id)!;
    return [
      ref,
      issue.title,
      `severity ${issue.severity}`,
      `status ${issue.status}`,
      `confidence ${issue.confidence}`,
      `department ${departmentForInsightType(issue.insightType) ?? 'none'}`,
      `detected ${issue.detectedAt.toISOString().slice(0, 10)}`,
      description.get(id) ?? '',
    ]
      .filter(Boolean)
      .join(' | ');
  });

  const prompt = `Week: ${formatReportPeriod(periodStart, periodEnd, organization.timezone)}
Current Operational Health Score: ${organization.healthScore ?? 'insufficient data'}

Events this week, by type and severity:
${describeCounts(thisWeek)}

Events the week before, for comparison:
${describeCounts(lastWeek)}

Issues (ref | title | severity | status | confidence | department | detected | description):
${issueLines.length > 0 ? issueLines.join('\n') : 'none'}

Write this week's memo from this data.`;

  let output: unknown;
  try {
    output = await generateStructuredOutput({
      tier: 'reasoning',
      system: SYSTEM_PROMPT,
      prompt,
      toolName: 'report_weekly_summary',
      toolDescription: 'Report the weekly operations memo.',
      inputSchema: weeklyMemoToolSchema,
    });
  } catch (error) {
    logger.error('generate_weekly_report.failed', {
      organizationId,
      error: String(error),
    });
    throw error;
  }

  const parsed = weeklyMemoOutputSchema.safeParse(output);
  if (!parsed.success) {
    logger.error('generate_weekly_report.invalid_output', {
      organizationId,
      issues: parsed.error.issues,
    });
    throw new Error(
      'The report could not be generated from the available data.',
    );
  }
  const resolved = resolveMemoRefs(parsed.data, refs);
  if (!resolved.ok) {
    logger.error('generate_weekly_report.unknown_issue_refs', {
      organizationId,
      unknownRefs: resolved.unknownRefs,
    });
    throw new Error('The report cited issues that were not in its data.');
  }

  const report = await db.report.create({
    data: {
      organizationId,
      type: 'Weekly',
      periodStart,
      periodEnd,
      content: resolved.memo,
      userId,
    },
  });

  return report.id;
}

/**
 * The report nobody asked for by hand: the Monday schedule's. Returns the
 * one already written for this week if there is one, so a retry after a
 * lost connection never pays for or stores a second.
 */
export async function writeAutomaticWeeklyReport(
  organizationId: string,
  period: { start: Date; end: Date },
): Promise<string> {
  const existing = await db.report.findFirst({
    where: {
      organizationId,
      type: 'Weekly',
      userId: null,
      periodStart: period.start,
      periodEnd: period.end,
    },
    select: { id: true },
  });
  return (
    existing?.id ?? (await generateWeeklyReport(organizationId, null, period))
  );
}
