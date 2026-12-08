// The Ask page's answer contract (Figma "10 · AI Assistant"). Pure — types,
// reference resolution and text helpers only, so it's unit-tested; the
// queries live in lib/ai/assistant-context.ts and the model call in
// lib/ai/assistant.ts.
//
// Developer-approved design: the model never states a number. It answers
// by pointing at numbered facts OpsLens counted itself ("F3") and at open
// issues ("I2"); the page shows OpsLens's own value, baseline and source
// for each fact. A reference that wasn't offered rejects the whole answer,
// the same rule as lib/reports.ts's resolveMemoRefs.

import type { AssistantAnswerOutput } from '@/lib/ai/schemas';

export const ANSWER_VERSION = 1;

export type ConfidenceLevel =
  'High' | 'Medium' | 'Low' | 'InsufficientEvidence';

/** Something OpsLens counted from the organization's own rows. */
export type Fact = {
  ref: string;
  /** "Late deliveries, last 7 days" */
  label: string;
  /** Already formatted: "14", "NGN 1.2M", "68". */
  value: string;
  /** What to compare it with: "9 the 7 days before"; null when there's none. */
  baseline: string | null;
  /** Where it was counted from: "Deliveries", "Invoices", "Health score". */
  source: string;
  /** Where the source can be inspected. */
  href: string;
};

/** An open issue offered to the model by ref. */
export type IssueRefTarget = { ref: string; id: string; title: string };

export type AnswerKind =
  'answered' | 'insufficient' | 'out_of_scope' | 'too_broad';

export type StoredAnswer = {
  version: typeof ANSWER_VERSION;
  kind: AnswerKind;
  /** The lead answer; for insufficient, "what I do have". */
  answer: string | null;
  measured: Fact[];
  likelyWhy: {
    text: string;
    confidence: ConfidenceLevel;
    basis: string;
  } | null;
  /** What's uncertain; for insufficient, "what's missing". */
  notSure: { text: string; dataLink: boolean } | null;
  nextStep: {
    text: string;
    issue: { id: string; title: string } | null;
  } | null;
  /** Questions to try instead (out of scope, too broad). */
  suggestions: string[];
};

export type ResolveAnswerResult =
  { ok: true; answer: StoredAnswer } | { ok: false; unknownRefs: string[] };

/** Maps the model's refs back to OpsLens's own facts and issues. */
export function resolveAnswerRefs(
  output: AssistantAnswerOutput,
  facts: Fact[],
  issues: IssueRefTarget[],
): ResolveAnswerResult {
  const factByRef = new Map(facts.map((f) => [f.ref, f]));
  const issueByRef = new Map(issues.map((i) => [i.ref, i]));
  const unknown = new Set<string>();

  const measured: Fact[] = [];
  for (const ref of new Set(output.measured)) {
    const fact = factByRef.get(ref);
    if (fact) measured.push(fact);
    else unknown.add(ref);
  }

  let nextStep: StoredAnswer['nextStep'] = null;
  if (output.nextStep) {
    const ref = output.nextStep.issueRef;
    const issue = ref ? issueByRef.get(ref) : undefined;
    if (ref && !issue) unknown.add(ref);
    nextStep = {
      text: output.nextStep.text,
      issue: issue ? { id: issue.id, title: issue.title } : null,
    };
  }

  if (unknown.size > 0) return { ok: false, unknownRefs: [...unknown] };

  return {
    ok: true,
    answer: {
      version: ANSWER_VERSION,
      kind: output.kind,
      answer: output.answer,
      measured,
      likelyWhy: output.likelyWhy,
      notSure: output.notSure
        ? { text: output.notSure.text, dataLink: output.notSure.dataGap }
        : null,
      nextStep,
      suggestions: output.suggestions,
    },
  };
}

/** Distinct sources behind the measured facts, in order: "from 3 sources". */
export function answerSources(answer: StoredAnswer): string[] {
  return [...new Set(answer.measured.map((f) => f.source))];
}

export const INSUFFICIENT_TEXT =
  'I don’t have enough reliable evidence to answer this yet.';
export const TOO_BROAD_TEXT =
  'That covers a lot. Which area do you want to start with?';

export function outOfScopeText(organizationName: string): string {
  return `That’s outside what OpsLens can answer. It only uses ${organizationName}’s orders, deliveries, stock, invoices and complaints.`;
}

/** A plain-text copy for the audit trail (AIInteraction.answer). */
export function answerPlainText(answer: StoredAnswer): string {
  const lines: string[] = [];
  if (answer.kind === 'insufficient') lines.push(INSUFFICIENT_TEXT);
  if (answer.kind === 'too_broad') lines.push(TOO_BROAD_TEXT);
  if (answer.kind === 'out_of_scope')
    lines.push('Outside what OpsLens can answer.');
  if (answer.answer) lines.push(answer.answer);
  for (const fact of answer.measured) {
    lines.push(
      `Measured: ${fact.label}: ${fact.value}${fact.baseline ? ` (${fact.baseline})` : ''} [${fact.source}]`,
    );
  }
  if (answer.likelyWhy) {
    lines.push(
      `Likely why (${answer.likelyWhy.confidence}): ${answer.likelyWhy.text}`,
    );
  }
  if (answer.notSure) lines.push(`Not sure yet: ${answer.notSure.text}`);
  if (answer.nextStep)
    lines.push(`Suggested next step: ${answer.nextStep.text}`);
  if (answer.suggestions.length > 0) {
    lines.push(`Could ask: ${answer.suggestions.join(' / ')}`);
  }
  return lines.join('\n');
}

export const CONFIDENCE_TEXT: Record<ConfidenceLevel, string> = {
  High: 'High',
  Medium: 'Medium',
  Low: 'Low',
  InsufficientEvidence: 'Insufficient evidence',
};

export const FALLBACK_QUESTIONS = [
  'Why are deliveries late this week?',
  'Which invoices are overdue?',
  'What are customers complaining about?',
];

const MAX_TITLE = 70;

/**
 * Starter questions from the top open issues (by priority), topped up with
 * fixed examples so there are always three.
 */
export function starterQuestions(issueTitles: string[], count = 3): string[] {
  const fromIssues = issueTitles.slice(0, count).map((title) => {
    const clean = title.trim().replace(/[.?!]+$/, '');
    const short =
      clean.length > MAX_TITLE
        ? `${clean.slice(0, MAX_TITLE - 1).trimEnd()}…`
        : clean;
    return `What’s behind “${short}”?`;
  });
  const questions = [...fromIssues];
  for (const fallback of FALLBACK_QUESTIONS) {
    if (questions.length >= count) break;
    questions.push(fallback);
  }
  return questions;
}

/** What POST /api/assistant returns. */
export type AssistantResponse =
  | { ok: true; data: { interactionId: string | null; answer: StoredAnswer } }
  | { ok: false; error: { code: string; message: string } };

/**
 * The data types the facts in lib/assistant-facts.ts are counted from —
 * the Ask page lists exactly these as what it can answer from. Keep the two
 * in step: a type listed here must feed at least one fact.
 */
export const ASSISTANT_DATA_TYPES = [
  'deliveries',
  'orders',
  'complaints',
  'invoices',
  'inventory',
] as const;

/**
 * The Ask panel's suggested questions for one issue. Fixed wording, not
 * model-written, so they never claim anything about the data.
 */
export function issueQuestions(issue: {
  pendingRecommendation: string | null;
}): string[] {
  const pending = issue.pendingRecommendation?.trim().replace(/[.?!]+$/, '');
  const short =
    pending && pending.length > MAX_TITLE
      ? `${pending.slice(0, MAX_TITLE - 1).trimEnd()}…`
      : pending;
  return [
    'Why is this happening?',
    short
      ? `What should I weigh before deciding on “${short}”?`
      : 'What would make OpsLens more sure about this?',
    'Is this getting better or worse?',
  ];
}
