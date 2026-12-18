import type { IssueSeverity, IssueStatus } from '@prisma/client';

import { db } from '@/lib/db';
import { isClosed } from '@/lib/issues-feed';

/** Shortest query the server searches; shorter ones match too much. */
export const MIN_SEARCH_LENGTH = 2;
const MAX_RESULTS = 8;
// Fetch a few more than shown so open issues can be ranked above closed ones.
const CANDIDATES = 30;

export type IssueSearchResult = {
  id: string;
  title: string;
  severity: IssueSeverity;
  closed: boolean;
  /** Where the words were found, e.g. "Likely cause"; null for the title. */
  matchedIn: string | null;
  /** The words around the match, with ellipses; null for the title. */
  snippet: string | null;
};

type SearchableIssue = {
  id: string;
  title: string;
  description: string | null;
  severity: IssueSeverity;
  status: IssueStatus;
  priorityScore: number | null;
  detectedAt: Date;
  insight: {
    summary: string;
    rootCauseNarrative: string | null;
    evidence: { description: string }[];
  };
  recommendations: { title: string; description: string | null }[];
};

/** Up to `radius` characters each side of the match, cut at word edges. */
export function snippetAround(text: string, query: string, radius = 40) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const at = flat.toLowerCase().indexOf(query.toLowerCase());
  if (at === -1) return null;
  let start = Math.max(0, at - radius);
  let end = Math.min(flat.length, at + query.length + radius);
  if (start > 0) start = flat.indexOf(' ', start) + 1 || start;
  if (end < flat.length) end = flat.lastIndexOf(' ', end) || end;
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

/**
 * Which part of an issue the query was found in, first match wins in the
 * order a person reads the issue: title, summary, likely cause, evidence,
 * suggested next steps. Plain, case-insensitive text matching; no AI.
 */
export function describeMatch(
  issue: SearchableIssue,
  query: string,
): { matchedIn: string | null; snippet: string | null } | null {
  const q = query.toLowerCase();
  if (issue.title.toLowerCase().includes(q)) {
    return { matchedIn: null, snippet: null };
  }
  const fields: [string, (string | null)[]][] = [
    ['Summary', [issue.insight.summary, issue.description]],
    ['Likely cause', [issue.insight.rootCauseNarrative]],
    ['Evidence', issue.insight.evidence.map((e) => e.description)],
    [
      'Suggested next step',
      issue.recommendations.flatMap((r) => [r.title, r.description]),
    ],
  ];
  for (const [matchedIn, texts] of fields) {
    for (const text of texts) {
      const snippet = text ? snippetAround(text, query) : null;
      if (snippet) return { matchedIn, snippet };
    }
  }
  return null;
}

/** Open before closed, then by priority, then newest. */
export function rankResults<
  T extends {
    status: IssueStatus;
    priorityScore: number | null;
    detectedAt: Date;
  },
>(issues: T[]): T[] {
  return [...issues].sort(
    (a, b) =>
      Number(isClosed(a.status)) - Number(isClosed(b.status)) ||
      (b.priorityScore ?? -1) - (a.priorityScore ?? -1) ||
      b.detectedAt.getTime() - a.detectedAt.getTime(),
  );
}

/**
 * Issues in one organization whose words contain the query (UX audit item
 * 8). Scoped by organization in the query itself.
 */
export async function searchIssues(
  organizationId: string,
  rawQuery: string,
): Promise<IssueSearchResult[]> {
  const query = rawQuery.trim().slice(0, 100);
  if (query.length < MIN_SEARCH_LENGTH) return [];
  const has = { contains: query, mode: 'insensitive' as const };

  // Two round trips, not one per relation: first the matching issues
  // (relation filters run inside that one query), then only the matching
  // text for those issues, fetched in parallel. Every query is scoped to the
  // organization, including the follow-ups.
  const found = await db.issue.findMany({
    where: {
      organizationId,
      OR: [
        { title: has },
        { description: has },
        { insight: { summary: has } },
        { insight: { rootCauseNarrative: has } },
        { insight: { evidence: { some: { description: has } } } },
        { recommendations: { some: { title: has } } },
        { recommendations: { some: { description: has } } },
      ],
    },
    select: {
      id: true,
      insightId: true,
      title: true,
      description: true,
      severity: true,
      status: true,
      priorityScore: true,
      detectedAt: true,
    },
    orderBy: { detectedAt: 'desc' },
    take: CANDIDATES,
  });
  if (found.length === 0) return [];

  const insightIds = [...new Set(found.map((i) => i.insightId))];
  const issueIds = found.map((i) => i.id);
  const [insights, evidence, recommendations] = await Promise.all([
    db.insight.findMany({
      where: { organizationId, id: { in: insightIds } },
      select: { id: true, summary: true, rootCauseNarrative: true },
    }),
    db.evidence.findMany({
      where: {
        insightId: { in: insightIds },
        insight: { organizationId },
        description: has,
      },
      select: { insightId: true, description: true },
    }),
    db.recommendation.findMany({
      where: {
        organizationId,
        issueId: { in: issueIds },
        OR: [{ title: has }, { description: has }],
      },
      select: { issueId: true, title: true, description: true },
    }),
  ]);

  const insightById = new Map(insights.map((i) => [i.id, i]));
  const issues: SearchableIssue[] = found.map((issue) => {
    const insight = insightById.get(issue.insightId);
    return {
      ...issue,
      insight: {
        summary: insight?.summary ?? '',
        rootCauseNarrative: insight?.rootCauseNarrative ?? null,
        evidence: evidence.filter((e) => e.insightId === issue.insightId),
      },
      recommendations: recommendations.filter((r) => r.issueId === issue.id),
    };
  });

  return rankResults(issues)
    .flatMap((issue) => {
      const match = describeMatch(issue, query);
      return match
        ? [
            {
              id: issue.id,
              title: issue.title,
              severity: issue.severity,
              closed: isClosed(issue.status),
              ...match,
            },
          ]
        : [];
    })
    .slice(0, MAX_RESULTS);
}
