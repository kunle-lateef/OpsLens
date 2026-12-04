import { z } from 'zod';

// Zod schemas for each pipeline stage's structured output — see
// architecture.md's AI Processing section. Every piece of AI-generated
// structured output is validated against one of these before it touches
// the database, per security.md's "AI output is never persisted
// unvalidated." A matching hand-maintained JSON schema (for the Claude
// tool_choice call) sits next to each one — keep them in sync; see
// lib/ai/client.ts for why this project isn't pulling in a zod-to-json-schema
// dependency for three call sites.

export const confidenceLevelSchema = z.enum([
  'High',
  'Medium',
  'Low',
  'InsufficientEvidence',
]);
export const issueSeveritySchema = z.enum([
  'Critical',
  'High',
  'Medium',
  'Low',
]);

// --- Stage 1: Insight detection ---

const evidenceInputSchema = z.object({
  sourceType: z.string().min(1),
  sourceId: z.string().min(1).optional(),
  description: z.string().min(1),
  metricValue: z.number().optional(),
  comparisonValue: z.number().optional(),
  period: z.string().optional(),
  relevanceScore: z.number().min(0).max(1).optional(),
});

export const insightDetectionOutputSchema = z.object({
  insights: z.array(
    z.object({
      type: z.string().min(1),
      title: z.string().min(1).max(200),
      summary: z.string().min(1),
      severity: issueSeveritySchema,
      confidence: confidenceLevelSchema,
      impactScore: z.number().min(0).max(100).optional(),
      // Required at creation for every Insight — see AGENTS.md's Non-Negotiables.
      evidence: z.array(evidenceInputSchema).min(1),
    }),
  ),
});

export const insightDetectionToolSchema = {
  type: 'object',
  properties: {
    insights: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            description: 'SCREAMING_SNAKE_CASE category, e.g. DELIVERY_DELAYED',
          },
          title: { type: 'string' },
          summary: { type: 'string' },
          severity: {
            type: 'string',
            enum: ['Critical', 'High', 'Medium', 'Low'],
          },
          confidence: {
            type: 'string',
            enum: ['High', 'Medium', 'Low', 'InsufficientEvidence'],
          },
          impactScore: { type: 'number', minimum: 0, maximum: 100 },
          evidence: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                sourceType: { type: 'string' },
                sourceId: { type: 'string' },
                description: { type: 'string' },
                metricValue: { type: 'number' },
                comparisonValue: { type: 'number' },
                period: { type: 'string' },
                relevanceScore: { type: 'number', minimum: 0, maximum: 1 },
              },
              required: ['sourceType', 'description'],
            },
          },
        },
        required: [
          'type',
          'title',
          'summary',
          'severity',
          'confidence',
          'evidence',
        ],
      },
    },
  },
  required: ['insights'],
} as const;

// --- Stage 2: Root-cause explanation ---

export const rootCauseOutputSchema = z.object({
  rootCauseNarrative: z.string().min(1),
  contributingFactors: z
    .array(
      z.object({
        description: z.string().min(1),
        relevanceScore: z.number().min(0).max(1).optional(),
      }),
    )
    .min(1),
});

export const rootCauseToolSchema = {
  type: 'object',
  properties: {
    rootCauseNarrative: {
      type: 'string',
      description:
        'Hedged language only ("likely," "contributing factor," "correlated") — never asserts causation.',
    },
    contributingFactors: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          relevanceScore: { type: 'number', minimum: 0, maximum: 1 },
        },
        required: ['description'],
      },
    },
  },
  required: ['rootCauseNarrative', 'contributingFactors'],
} as const;

// --- Stage 3: Recommendation generation ---

export const recommendationOutputSchema = z.object({
  recommendations: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().min(1),
        expectedImpact: z.string().min(1).optional(),
        confidence: confidenceLevelSchema,
        rationale: z.string().min(1),
      }),
    )
    .min(1),
});

export const recommendationToolSchema = {
  type: 'object',
  properties: {
    recommendations: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          expectedImpact: { type: 'string' },
          confidence: {
            type: 'string',
            enum: ['High', 'Medium', 'Low', 'InsufficientEvidence'],
          },
          rationale: { type: 'string' },
        },
        required: ['title', 'description', 'confidence', 'rationale'],
      },
    },
  },
  required: ['recommendations'],
} as const;

// --- Weekly AI Operations Report (Phase 6 — not one of architecture.md's ---
// --- three numbered AI Processing stages, but the same trust rules apply ---

export const weeklyReportOutputSchema = z.object({
  biggestWins: z.array(z.string().min(1)).max(5),
  biggestRisks: z.array(z.string().min(1)).max(5),
  anomalies: z.array(z.string().min(1)).max(5),
  predictedRisks: z.array(z.string().min(1)).max(5),
  recommendedPriorities: z.array(z.string().min(1)).max(5),
});

export const weeklyReportToolSchema = {
  type: 'object',
  properties: {
    biggestWins: {
      type: 'array',
      items: { type: 'string' },
      description:
        'What improved this week — historical fact, not interpretation.',
    },
    biggestRisks: {
      type: 'array',
      items: { type: 'string' },
      description:
        'What deteriorated this week — historical fact, not interpretation.',
    },
    anomalies: {
      type: 'array',
      items: { type: 'string' },
      description: 'What changed unexpectedly.',
    },
    predictedRisks: {
      type: 'array',
      items: { type: 'string' },
      description:
        'What may require attention soon — clearly an AI prediction, hedged, never stated as certain.',
    },
    recommendedPriorities: {
      type: 'array',
      items: { type: 'string' },
      description: 'What management should focus on.',
    },
  },
  required: [
    'biggestWins',
    'biggestRisks',
    'anomalies',
    'predictedRisks',
    'recommendedPriorities',
  ],
} as const;

// --- Weekly memo (the report's second shape, Figma "Reports — Weekly ---
// --- memo", 71:3123). The one above stays so earlier reports still open. ---
//
// The model may point at an issue only by the short ref it was given in
// the prompt ("I1", "I3"); lib/reports.ts maps refs back to real issue ids
// and rejects the whole report if any ref wasn't offered. It never states
// a confidence: the page shows the cited issue's recorded confidence.

const ISSUE_REF = /^I\d{1,2}$/;
const issueRef = z.string().regex(ISSUE_REF).nullable();

const memoItemSchema = z.object({
  text: z.string().min(1).max(240),
  issueRef,
});

export const weeklyMemoOutputSchema = z.object({
  headline: z.string().min(1).max(90),
  summary: z.string().min(1).max(700),
  wentWrong: z.array(memoItemSchema).max(5),
  worthWatching: z.array(memoItemSchema).max(5),
  wentWell: z.array(memoItemSchema).max(5),
  // An estimate must rest on a cited issue, so it can show that issue's
  // confidence rather than one the model made up.
  estimates: z
    .array(
      z.object({
        text: z.string().min(1).max(240),
        issueRef: z.string().regex(ISSUE_REF),
      }),
    )
    .max(3),
  recommendations: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        reason: z.string().min(1).max(240),
        issueRef,
      }),
    )
    .max(3),
});

export type WeeklyMemoOutput = z.infer<typeof weeklyMemoOutputSchema>;

const memoItemJson = {
  type: 'object',
  properties: {
    text: { type: 'string', description: 'One plain sentence.' },
    issueRef: {
      type: ['string', 'null'],
      description:
        'The ref of the listed issue this is about (e.g. "I2"), or null if none of them.',
    },
  },
  required: ['text', 'issueRef'],
} as const;

export const weeklyMemoToolSchema = {
  type: 'object',
  properties: {
    headline: {
      type: 'string',
      description:
        'The week in under 10 words, plain and factual, e.g. "A late restock reached customers".',
    },
    summary: {
      type: 'string',
      description:
        'Two to four sentences on what happened this week and how the parts connect. Facts only.',
    },
    wentWrong: {
      type: 'array',
      items: memoItemJson,
      description: 'What got worse this week — historical fact, not guesses.',
    },
    worthWatching: {
      type: 'array',
      items: memoItemJson,
      description:
        'Signals that are not yet confirmed. Usually an issue with Low confidence or not enough evidence.',
    },
    wentWell: {
      type: 'array',
      items: memoItemJson,
      description: 'What improved or held up this week — historical fact.',
    },
    estimates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description:
              'What may happen next week, hedged ("may", "could"), never stated as certain.',
          },
          issueRef: {
            type: 'string',
            description: 'The ref of the listed issue this estimate rests on.',
          },
        },
        required: ['text', 'issueRef'],
      },
      description:
        'At most three forward-looking estimates, each resting on a listed issue.',
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'A suggested next step, as an imperative.',
          },
          reason: {
            type: 'string',
            description: 'The fact from the data that makes it worth doing.',
          },
          issueRef: {
            type: ['string', 'null'],
            description:
              'The ref of the listed issue where this would be decided, or null.',
          },
        },
        required: ['title', 'reason', 'issueRef'],
      },
      description:
        'At most three suggestions for the user to decide on. Never written as decisions already made.',
    },
  },
  required: [
    'headline',
    'summary',
    'wentWrong',
    'worthWatching',
    'wentWell',
    'estimates',
    'recommendations',
  ],
} as const;
