import { env } from '@/lib/env';

// Dev-only stand-in for the real Claude API — see AGENTS.md's "walk me
// through Deepseek" conversation: the developer needed to exercise the
// full ingestion → insight → issue → recommendation pipeline before a real
// ANTHROPIC_API_KEY was available. Every fixture below still passes through
// the exact same Zod validation in lib/ai/schemas.ts that real Claude output
// does — this replaces the network call, not the trust boundary.
//
// Hard-gated to non-production so this can never fabricate a "real" AI
// conclusion for an actual customer, which is precisely the failure
// AGENTS.md's core principle exists to prevent. `NODE_ENV` gating is
// deliberate over relying on the developer to remember to unset
// AI_MOCK_MODE before deploying: Vercel Preview/Production builds always
// set NODE_ENV=production, so this stays off even if the env var were left
// set by accident. This is the load-bearing safety mechanism — the fixture
// content below is deliberately written to read as ordinary, plausible
// output (not visibly stamped "MOCK" in the UI, per the developer's
// request) precisely because this gate is what keeps it out of anything but
// a local dev session, not a text label a viewer might or might not notice.
export function isAiMockModeEnabled(): boolean {
  return env.AI_MOCK_MODE === 'true' && process.env.NODE_ENV !== 'production';
}

// Internal-only marker (never rendered anywhere in the UI — stored in
// Evidence.sourceId, which no component reads) so
// lib/intelligence/create-mock-fixture-issue.ts can tell whether it's
// already run for an organization without matching on visible text.
export const MOCK_FIXTURE_MARKER = 'opslens-mock-fixture';

// Grounded in prisma/seed.ts's own demo narrative (Supplier A begins
// responding more slowly -> inventory drops -> warehouse backlog ->
// delivery delays -> complaints) so the content reads as a plausible
// analysis of that org's data, in the same hedged style
// lib/intelligence/detect-insights.ts's real system prompt requires —
// rather than as obviously-synthetic placeholder text.
function mockInsightDetection() {
  return {
    insights: [
      {
        type: 'DELIVERY_DELAYED',
        title: 'Delivery delays have increased over the past two weeks',
        summary:
          'The number of delayed deliveries has risen sharply since the start of week two, alongside a corresponding increase in customer complaints referencing late delivery. The pattern is concentrated among orders fulfilled through Supplier A.',
        severity: 'High',
        confidence: 'Medium',
        impactScore: 62,
        evidence: [
          {
            sourceType: 'metric',
            description:
              'Delivery delay count over the last 30 days is 14, compared with a baseline of 6 over the prior period.',
            metricValue: 14,
            comparisonValue: 6,
            period: 'last 30 days',
            relevanceScore: 0.8,
          },
          {
            sourceType: 'event',
            description:
              'A supplier delay was recorded for Supplier A roughly two weeks ago, shortly before delivery delays began trending upward.',
            relevanceScore: 0.7,
          },
        ],
      },
    ],
  };
}

function mockRootCause() {
  return {
    rootCauseNarrative:
      "The rise in delivery delays is likely connected to a slowdown from Supplier A that began roughly two weeks ago. A drop in inventory availability and a reported warehouse backlog followed shortly after, which is consistent with a single upstream disruption working through the fulfillment chain — though the data available doesn't fully rule out other contributing factors.",
    contributingFactors: [
      {
        description:
          "Supplier A's response time appears to have slowed starting in week two, ahead of the increase in delivery delays.",
        relevanceScore: 0.8,
      },
      {
        description:
          'A warehouse backlog was recorded shortly after inventory levels dropped, consistent with a downstream effect of reduced supply.',
        relevanceScore: 0.6,
      },
    ],
  };
}

function mockRecommendations() {
  return {
    recommendations: [
      {
        title: "Review Supplier A's current order fulfillment performance",
        description:
          'Reach out to Supplier A to understand the cause of the recent slowdown and get an expected recovery timeline before more orders are affected.',
        expectedImpact:
          'Could reduce further delivery delays and the complaints that tend to follow them.',
        confidence: 'Medium',
        rationale:
          'The available evidence points to Supplier A as the likely originating factor, so addressing it directly is the most targeted next step.',
      },
    ],
  };
}

// The weekly memo cites issues only by the refs its prompt lists ("I1 | …"),
// so the fixture reads them from the prompt: it points at the first one
// offered, and cites nothing when none are — the same rule a real answer
// must meet to pass lib/reports.ts's resolveMemoRefs.
function mockWeeklyReport(prompt: string) {
  const ref = /^(I\d+) \|/m.exec(prompt)?.[1] ?? null;
  return {
    headline: 'Late deliveries rose and complaints followed',
    summary:
      'Delivery delays climbed for a second week, and most of them trace back to one supplier. Complaints about late orders rose alongside them. Order volume held steady.',
    wentWrong: [
      {
        text: 'Delayed deliveries rose on the week before, most of them from one supplier.',
        issueRef: ref,
      },
    ],
    worthWatching: [
      {
        text: 'Complaints about late orders are climbing, but it is not yet clear they will keep rising.',
        issueRef: null,
      },
    ],
    wentWell: [
      { text: 'Order volume held steady despite the delays.', issueRef: null },
    ],
    estimates: ref
      ? [
          {
            text: 'If the supplier stays slow, late deliveries may keep rising next week.',
            issueRef: ref,
          },
        ]
      : [],
    recommendations: [
      {
        title: 'Ask the supplier for a recovery date',
        reason: 'Most of this week’s delays trace back to their shipments.',
        issueRef: ref,
      },
    ],
  };
}

/**
 * Returns a schema-valid fixture for the given tool_choice name — see
 * lib/ai/schemas.ts for the schema each of these must satisfy, and the
 * lib/intelligence/*.ts files for which toolName each pipeline stage passes.
 */
export function getMockStructuredOutput(
  toolName: string,
  prompt = '',
): unknown {
  switch (toolName) {
    case 'report_insights':
      return mockInsightDetection();
    case 'report_root_cause':
      return mockRootCause();
    case 'report_recommendations':
      return mockRecommendations();
    case 'report_weekly_summary':
      return mockWeeklyReport(prompt);
    case 'answer_question':
      return mockAssistantAnswer(prompt);
    default:
      throw new Error(`No mock fixture registered for tool "${toolName}".`);
  }
}

// The Ask page's answer cites facts and issues only by the refs its prompt
// lists ("F2 | …", "I1 | …"), so the fixture reads them from the prompt —
// the same rule a real answer must meet to pass lib/assistant.ts's
// resolveAnswerRefs. "Show me everything" gets the too-broad reply so that
// state can be exercised locally too.
function mockAssistantAnswer(prompt: string) {
  const question = /^Question: (.*)$/m.exec(prompt)?.[1] ?? '';
  if (/everything|all of it/i.test(question)) {
    return {
      kind: 'too_broad',
      answer: null,
      measured: [],
      likelyWhy: null,
      notSure: null,
      nextStep: null,
      suggestions: [
        'Late deliveries',
        'Stock-outs',
        'Money owed',
        'Complaints',
      ],
    };
  }
  const factRef = (label: RegExp) =>
    new RegExp('^(F\\d+) \\| ' + label.source, 'm').exec(prompt)?.[1];
  const measured = [
    factRef(/Late deliveries/),
    factRef(/Complaints, last 7 days/),
    factRef(/Stock lines at or below/),
    // On an issue's Ask panel, its first recorded evidence row too.
    factRef(/.*\[Evidence on this issue\]$/),
  ].filter((ref): ref is string => Boolean(ref));
  const issueRef = /^(I\d+) \|/m.exec(prompt)?.[1] ?? null;
  return {
    kind: 'answered',
    answer:
      'Late deliveries are the main pressure point right now, and complaints are following the same pattern.',
    measured,
    likelyWhy: {
      text: 'A slowdown from one supplier is a likely contributing factor: the delays started shortly after their shipments slipped.',
      confidence: 'Medium',
      basis: 'timing matches, cause not proven',
    },
    notSure: {
      text: 'Some delivery rows have no delivered date, so the delay count may change once they are filled in.',
      dataGap: true,
    },
    nextStep: {
      text: 'Ask the supplier for a recovery date before reordering elsewhere.',
      issueRef,
    },
    suggestions: [],
  };
}
