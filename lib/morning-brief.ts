import type {
  ConfidenceLevel,
  IssueSeverity,
  IssueStatus,
} from '@prisma/client';

import { db } from '@/lib/db';
import {
  getHealthScoreHistory,
  recomputeHealthScore,
  type HealthScoreResult,
} from '@/lib/health-score';
import type { EvidenceItem } from '@/components/issues/EvidencePanel';

const DAY_MS = 24 * 60 * 60 * 1000;
const CLOSED_STATUSES: IssueStatus[] = ['Resolved', 'Dismissed'];
export const RANKED_ISSUE_LIMIT = 5;
const RECOMMENDATION_EVIDENCE_LIMIT = 3;

export type BriefIssue = {
  id: string;
  title: string;
  description: string | null;
  severity: IssueSeverity;
  impactAmount: number | null;
  impactCurrency: string | null;
};

export type KeyFigures = {
  /** Null when the organization has never imported a delivery. */
  lateDeliveries: { thisWeek: number; lastWeek: number } | null;
  /** Null when the organization has no inventory rows. */
  stock: { atZero: number; belowReorder: number } | null;
  overdueInvoices: {
    count: number;
    amount: number;
    /** Only set when every overdue invoice shares one currency. */
    currency: string | null;
    topCustomer: { name: string; count: number } | null;
  };
};

export type MorningBriefData = {
  healthScore: HealthScoreResult;
  healthHistory: { overall: number; capturedAt: Date }[];
  keyFigures: KeyFigures;
  /** The top-ranked open issue, with the summary OpsLens wrote for it. */
  lead: {
    issueId: string;
    title: string;
    summary: string;
    confidence: ConfidenceLevel;
    detectedAt: Date;
  } | null;
  rankedIssues: BriefIssue[];
  openIssueCount: number;
  topRecommendation: {
    title: string;
    rationale: string | null;
    confidence: ConfidenceLevel;
    issueId: string;
    issueTitle: string;
    evidence: EvidenceItem[];
  } | null;
};

/**
 * Gathers everything the Morning Brief page needs. Every figure is counted
 * from this organization's own rows; the only AI-written text is an
 * Issue's title and its Insight's summary, both already validated when they
 * were stored. Extracted out of the page component because computing date
 * ranges from the current time inside a component trips React's purity rule.
 */
export async function getMorningBriefData(
  organizationId: string,
): Promise<MorningBriefData> {
  const now = Date.now();
  const weekAgo = new Date(now - 7 * DAY_MS);
  const twoWeeksAgo = new Date(now - 14 * DAY_MS);

  const [
    healthScore,
    deliveryCount,
    lateThisWeek,
    lateLastWeek,
    inventoryCount,
    stockAtZero,
    stockBelowReorder,
    overdueInvoices,
    topOverdueCustomer,
    rankedIssues,
    openIssueCount,
    recommendation,
  ] = await Promise.all([
    recomputeHealthScore(organizationId),
    db.delivery.count({ where: { organizationId } }),
    // Same definition the Delivery health part uses (DELIVERY_DELAYED
    // events), so the two never disagree on what "late" means.
    db.operationalEvent.count({
      where: {
        organizationId,
        type: 'DELIVERY_DELAYED',
        timestamp: { gte: weekAgo },
      },
    }),
    db.operationalEvent.count({
      where: {
        organizationId,
        type: 'DELIVERY_DELAYED',
        timestamp: { gte: twoWeeksAgo, lt: weekAgo },
      },
    }),
    db.inventoryItem.count({ where: { organizationId } }),
    db.inventoryItem.count({ where: { organizationId, quantity: { lte: 0 } } }),
    db.inventoryItem.count({
      where: {
        organizationId,
        quantity: { gt: 0, lte: db.inventoryItem.fields.reorderThreshold },
      },
    }),
    db.invoice.findMany({
      where: { organizationId, status: 'overdue' },
      select: { amount: true, currency: true },
    }),
    db.invoice.groupBy({
      by: ['customerId'],
      where: { organizationId, status: 'overdue' },
      _sum: { amount: true },
      _count: { _all: true },
      orderBy: { _sum: { amount: 'desc' } },
      take: 1,
    }),
    db.issue.findMany({
      where: { organizationId, status: { notIn: CLOSED_STATUSES } },
      orderBy: [
        { priorityScore: { sort: 'desc', nulls: 'last' } },
        { detectedAt: 'desc' },
      ],
      take: RANKED_ISSUE_LIMIT,
      select: {
        id: true,
        title: true,
        description: true,
        severity: true,
        impactAmount: true,
        impactCurrency: true,
        detectedAt: true,
        insight: { select: { summary: true, confidence: true } },
      },
    }),
    db.issue.count({
      where: { organizationId, status: { notIn: CLOSED_STATUSES } },
    }),
    db.recommendation.findFirst({
      where: { organizationId, status: 'Pending' },
      orderBy: [
        { issue: { priorityScore: { sort: 'desc', nulls: 'last' } } },
        { createdAt: 'desc' },
      ],
      select: {
        title: true,
        rationale: true,
        confidence: true,
        issue: {
          select: {
            id: true,
            title: true,
            insight: {
              select: {
                evidence: {
                  orderBy: { relevanceScore: { sort: 'desc', nulls: 'last' } },
                  take: RECOMMENDATION_EVIDENCE_LIMIT,
                  select: {
                    id: true,
                    sourceType: true,
                    description: true,
                    metricValue: true,
                    comparisonValue: true,
                    period: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  // Sequenced after recomputeHealthScore, which writes today's snapshot, so
  // today's point is already in the history rather than racing that write.
  const healthHistory = await getHealthScoreHistory(organizationId);

  const topGroup = topOverdueCustomer[0];
  const topCustomer = topGroup
    ? await db.customer.findFirst({
        where: { id: topGroup.customerId, organizationId },
        select: { name: true },
      })
    : null;

  const currencies = new Set(overdueInvoices.map((i) => i.currency));
  const [onlyCurrency] = currencies;

  const leadIssue = rankedIssues[0];

  return {
    healthScore,
    healthHistory,
    keyFigures: {
      lateDeliveries:
        deliveryCount === 0
          ? null
          : { thisWeek: lateThisWeek, lastWeek: lateLastWeek },
      stock:
        inventoryCount === 0
          ? null
          : { atZero: stockAtZero, belowReorder: stockBelowReorder },
      overdueInvoices: {
        count: overdueInvoices.length,
        amount: overdueInvoices.reduce((sum, i) => sum + Number(i.amount), 0),
        currency: currencies.size === 1 ? (onlyCurrency ?? null) : null,
        topCustomer:
          topGroup && topCustomer
            ? { name: topCustomer.name, count: topGroup._count._all }
            : null,
      },
    },
    lead: leadIssue
      ? {
          issueId: leadIssue.id,
          title: leadIssue.title,
          summary: leadIssue.insight.summary,
          confidence: leadIssue.insight.confidence,
          detectedAt: leadIssue.detectedAt,
        }
      : null,
    rankedIssues: rankedIssues.map((issue) => ({
      id: issue.id,
      title: issue.title,
      description: issue.description,
      severity: issue.severity,
      impactAmount:
        issue.impactAmount === null ? null : Number(issue.impactAmount),
      impactCurrency: issue.impactCurrency,
    })),
    openIssueCount,
    topRecommendation: recommendation
      ? {
          title: recommendation.title,
          rationale: recommendation.rationale,
          confidence: recommendation.confidence,
          issueId: recommendation.issue.id,
          issueTitle: recommendation.issue.title,
          evidence: recommendation.issue.insight.evidence,
        }
      : null,
  };
}
