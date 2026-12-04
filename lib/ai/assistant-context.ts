import type { Fact, IssueRefTarget } from '@/lib/assistant';
import { buildFacts, type AssistantCounts } from '@/lib/assistant-facts';
import { db } from '@/lib/db';

// Every query here is scoped to the requesting user's organization
// explicitly, regardless of what the question asks for — see security.md's
// AI Assistant Guardrails and Multi-Tenant Isolation sections. This is the
// actual enforcement point: the model never sees another organization's
// rows to leak in the first place, so no amount of prompt phrasing can pull
// them out. Every retrieval call the assistant makes goes through this one
// function, so the boundary lives in exactly one place.

const DAY = 24 * 60 * 60 * 1000;

async function countAssistantData(
  organizationId: string,
  now: Date,
): Promise<AssistantCounts> {
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const twoWeeksAgo = new Date(now.getTime() - 14 * DAY);
  const monthAgo = new Date(now.getTime() - 30 * DAY);
  const thisWeek = { gte: weekAgo, lte: now };
  const lastWeek = { gte: twoWeeksAgo, lt: weekAgo };

  const [
    organization,
    delayedThisWeek,
    delayedLastWeek,
    ordersThisWeek,
    ordersLastWeek,
    complaintsThisWeek,
    complaintsLastWeek,
    complaintCategories,
    overdueByCurrency,
    largestOverdue,
    inventoryLines,
    atOrBelowReorder,
    atZero,
  ] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { healthScore: true, healthScoreAlgorithmVersion: true },
    }),
    db.operationalEvent.count({
      where: { organizationId, type: 'DELIVERY_DELAYED', timestamp: thisWeek },
    }),
    db.operationalEvent.count({
      where: { organizationId, type: 'DELIVERY_DELAYED', timestamp: lastWeek },
    }),
    db.order.count({ where: { organizationId, orderedAt: thisWeek } }),
    db.order.count({ where: { organizationId, orderedAt: lastWeek } }),
    db.complaint.count({ where: { organizationId, createdAt: thisWeek } }),
    db.complaint.count({ where: { organizationId, createdAt: lastWeek } }),
    db.complaint.groupBy({
      by: ['category'],
      where: {
        organizationId,
        createdAt: { gte: monthAgo },
        category: { not: null },
      },
      _count: { _all: true },
      orderBy: { _count: { category: 'desc' } },
      take: 5,
    }),
    db.invoice.groupBy({
      by: ['currency'],
      where: { organizationId, status: 'overdue' },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    db.invoice.findMany({
      where: { organizationId, status: 'overdue' },
      orderBy: { amount: 'desc' },
      take: 5,
      select: {
        amount: true,
        currency: true,
        dueAt: true,
        customer: { select: { name: true } },
      },
    }),
    db.inventoryItem.count({ where: { organizationId } }),
    db.inventoryItem.count({
      where: {
        organizationId,
        quantity: { lte: db.inventoryItem.fields.reorderThreshold },
      },
    }),
    db.inventoryItem.count({ where: { organizationId, quantity: { lte: 0 } } }),
  ]);

  return {
    health: {
      score: organization.healthScore,
      version: organization.healthScoreAlgorithmVersion,
    },
    deliveries: { delayedThisWeek, delayedLastWeek },
    orders: { thisWeek: ordersThisWeek, lastWeek: ordersLastWeek },
    complaints: {
      thisWeek: complaintsThisWeek,
      lastWeek: complaintsLastWeek,
      byCategory: complaintCategories
        .filter((c) => c.category)
        .map((c) => ({ category: c.category!, count: c._count._all })),
    },
    invoices: {
      overdueByCurrency: overdueByCurrency.map((group) => ({
        currency: group.currency ?? '',
        amount: Number(group._sum.amount ?? 0),
        count: group._count._all,
      })),
      largestOverdue: largestOverdue.map((inv) => ({
        customer: inv.customer.name,
        amount: Number(inv.amount),
        currency: inv.currency ?? '',
        dueAt: inv.dueAt,
      })),
    },
    inventory: { lines: inventoryLines, atOrBelowReorder, atZero },
  };
}

export type AssistantIssue = IssueRefTarget & {
  severity: string;
  status: string;
  confidence: string;
  summary: string;
  rootCause: string | null;
  pendingRecommendations: string[];
};

export type AssistantContext = {
  organizationName: string;
  facts: Fact[];
  issues: AssistantIssue[];
};

export async function gatherAssistantContext(
  organizationId: string,
  now = new Date(),
): Promise<AssistantContext> {
  const [organization, counts, issues] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { name: true },
    }),
    countAssistantData(organizationId, now),
    db.issue.findMany({
      where: { organizationId, status: { notIn: ['Resolved', 'Dismissed'] } },
      orderBy: { priorityScore: 'desc' },
      take: 20,
      select: {
        id: true,
        title: true,
        severity: true,
        status: true,
        insight: {
          select: {
            confidence: true,
            summary: true,
            rootCauseNarrative: true,
          },
        },
        recommendations: {
          where: { organizationId, status: 'Pending' },
          select: { title: true },
          take: 3,
        },
      },
    }),
  ]);

  return {
    organizationName: organization.name,
    facts: buildFacts(counts),
    issues: issues.map((issue, index) => ({
      ref: `I${index + 1}`,
      id: issue.id,
      title: issue.title,
      severity: issue.severity,
      status: issue.status,
      confidence: issue.insight.confidence,
      summary: issue.insight.summary,
      rootCause: issue.insight.rootCauseNarrative,
      pendingRecommendations: issue.recommendations.map((r) => r.title),
    })),
  };
}
