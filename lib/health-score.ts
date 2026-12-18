import { db } from '@/lib/db';

// Operational Health Score — see architecture.md's Deterministic Scores
// section: a pure, versioned function over already-persisted data, never a
// model call. Bump HEALTH_SCORE_ALGORITHM_VERSION whenever the formula
// changes so a v1 score and a v2 score are never silently treated as
// comparable — see lib/health-score.test.ts for the exact behavior this
// version locks in.
//
// v2: no overall score until MIN_SCORED_COMPONENTS parts have data. Under
// v1 a single part could stand in for the whole business (one area at 100
// read as "health 100"). Scores from three or more parts are unchanged.
export const HEALTH_SCORE_ALGORITHM_VERSION = 2;

/** How many of the five parts need data before an overall score is shown. */
export const MIN_SCORED_COMPONENTS = 3;

// Configurable in the architecture, not hardcoded inline wherever the score
// is displayed — see architecture.md's Deterministic Scores section. Equal
// weighting is a documented v1 choice, not a claim that all five components
// matter equally in every business — revisit by bumping the version.
export const HEALTH_SCORE_WEIGHTS = {
  delivery: 0.2,
  inventory: 0.2,
  customer: 0.2,
  financial: 0.2,
  incident: 0.2,
} as const;

export type HealthComponentKey = keyof typeof HEALTH_SCORE_WEIGHTS;

export type HealthComponentResult =
  { score: number } | { score: null; reason: 'insufficient_data' };

export type HealthScoreInputs = {
  delivery: { totalDeliveries: number; delayedDeliveries: number };
  inventory: { totalInventoryItems: number; lowStockEvents: number };
  customer: { totalOrders: number; complaints: number };
  financial: { totalInvoicedAmount: number; overdueAmount: number };
  incident: { totalEvents: number; highSeverityEvents: number };
};

export type HealthScoreResult = {
  overall: number | null;
  algorithmVersion: number;
  components: Record<HealthComponentKey, HealthComponentResult>;
};

function scoreFromRate(badCount: number, total: number): HealthComponentResult {
  if (total === 0) return { score: null, reason: 'insufficient_data' };
  const rate = badCount / total;
  return { score: Math.max(0, Math.min(100, Math.round((1 - rate) * 100))) };
}

/**
 * Pure function — same inputs always produce the same output, and the
 * output can be explained by pointing at the rows that fed it, not by
 * re-asking an AI. If a component lacks sufficient underlying data, it
 * returns an explicit insufficient-data state rather than silently
 * averaging around the gap — see architecture.md's Deterministic Scores
 * section and the master spec's Operational Health Score section.
 */
export function calculateHealthScore(
  inputs: HealthScoreInputs,
): HealthScoreResult {
  const components: Record<HealthComponentKey, HealthComponentResult> = {
    delivery: scoreFromRate(
      inputs.delivery.delayedDeliveries,
      inputs.delivery.totalDeliveries,
    ),
    inventory:
      inputs.inventory.totalInventoryItems === 0
        ? { score: null, reason: 'insufficient_data' }
        : { score: Math.max(0, 100 - inputs.inventory.lowStockEvents * 10) },
    customer: scoreFromRate(
      inputs.customer.complaints,
      inputs.customer.totalOrders,
    ),
    financial:
      inputs.financial.totalInvoicedAmount === 0
        ? { score: null, reason: 'insufficient_data' }
        : {
            score: Math.max(
              0,
              Math.round(
                (1 -
                  inputs.financial.overdueAmount /
                    inputs.financial.totalInvoicedAmount) *
                  100,
              ),
            ),
          },
    incident:
      inputs.incident.totalEvents === 0
        ? { score: null, reason: 'insufficient_data' }
        : { score: Math.max(0, 100 - inputs.incident.highSeverityEvents * 5) },
  };

  const available = (Object.keys(components) as HealthComponentKey[]).filter(
    (key) => components[key].score !== null,
  );

  if (available.length < MIN_SCORED_COMPONENTS) {
    return {
      overall: null,
      algorithmVersion: HEALTH_SCORE_ALGORITHM_VERSION,
      components,
    };
  }

  const totalWeight = available.reduce(
    (sum, key) => sum + HEALTH_SCORE_WEIGHTS[key],
    0,
  );
  const weightedSum = available.reduce(
    (sum, key) =>
      sum + (components[key].score as number) * HEALTH_SCORE_WEIGHTS[key],
    0,
  );

  return {
    overall: Math.round(weightedSum / totalWeight),
    algorithmVersion: HEALTH_SCORE_ALGORITHM_VERSION,
    components,
  };
}

const WINDOW_DAYS = 30;

/**
 * The last-30-days query set that feeds calculateHealthScore, split out from
 * recomputeHealthScore so the Scenario Simulator (which needs the same
 * "Observed" inputs to project from, but must never write a cached score)
 * can reuse it without duplicating every query.
 *
 * `end` moves the 30 days back so they finish on that moment instead of now
 * (the Simulator's "30 days to the newest deliveries", UX audit d4). Only
 * the counted window moves: inventory items and each invoice's overdue
 * status are as recorded today, because neither keeps a history.
 */
export async function getHealthScoreInputs(
  organizationId: string,
  end?: Date,
): Promise<HealthScoreInputs> {
  const since = new Date(
    (end?.getTime() ?? Date.now()) - WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  // Without an end, "since" alone, exactly as the cached score has always
  // been counted.
  const range = end ? { gte: since, lt: end } : { gte: since };

  const [
    totalDeliveries,
    delayedDeliveries,
    totalInventoryItems,
    lowStockEvents,
    totalOrders,
    complaints,
    invoices,
    totalEvents,
    highSeverityEvents,
  ] = await Promise.all([
    db.delivery.count({ where: { organizationId, createdAt: range } }),
    db.operationalEvent.count({
      where: {
        organizationId,
        type: 'DELIVERY_DELAYED',
        timestamp: range,
      },
    }),
    db.inventoryItem.count({ where: { organizationId } }),
    db.operationalEvent.count({
      where: {
        organizationId,
        type: 'INVENTORY_LOW',
        timestamp: range,
      },
    }),
    db.order.count({ where: { organizationId, createdAt: range } }),
    db.complaint.count({
      where: { organizationId, createdAt: range },
    }),
    db.invoice.findMany({
      where: { organizationId, issuedAt: range },
      select: { amount: true, status: true },
    }),
    db.operationalEvent.count({
      where: { organizationId, timestamp: range },
    }),
    db.operationalEvent.count({
      where: {
        organizationId,
        severity: { in: ['Critical', 'High'] },
        timestamp: range,
      },
    }),
  ]);

  const totalInvoicedAmount = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.amount),
    0,
  );
  const overdueAmount = invoices
    .filter((invoice) => invoice.status === 'overdue')
    .reduce((sum, invoice) => sum + Number(invoice.amount), 0);

  return {
    delivery: { totalDeliveries, delayedDeliveries },
    inventory: { totalInventoryItems, lowStockEvents },
    customer: { totalOrders, complaints },
    financial: { totalInvoicedAmount, overdueAmount },
    incident: { totalEvents, highSeverityEvents },
  };
}

/**
 * Gathers this organization's last 30 days of data and recomputes + caches
 * the score — see architecture.md's Deterministic Scores section: "Both
 * scores are recalculated and cached... whenever a write changes an input
 * that feeds them." Call after ingestion and after any Issue/Recommendation
 * decision that could move the inputs.
 */
export async function recomputeHealthScore(
  organizationId: string,
): Promise<HealthScoreResult> {
  const inputs = await getHealthScoreInputs(organizationId);
  const result = calculateHealthScore(inputs);

  await db.organization.update({
    where: { id: organizationId },
    data: {
      healthScore: result.overall,
      healthScoreAlgorithmVersion: result.algorithmVersion,
    },
  });

  await recordDailySnapshot(organizationId, result.overall);

  return result;
}

// This runs on every Morning Brief page view (see lib/morning-brief.ts),
// not only when the underlying data actually changes — see
// db-migration-runner/SKILL.md's HealthScoreSnapshot note for why that
// means "insert unconditionally" would be wrong here. One row per
// organization per calendar day; a second call the same day updates the
// existing row instead of adding another.
async function recordDailySnapshot(
  organizationId: string,
  overall: number | null,
) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const existing = await db.healthScoreSnapshot.findFirst({
    where: { organizationId, capturedAt: { gte: todayStart } },
  });

  if (existing) {
    await db.healthScoreSnapshot.update({
      where: { id: existing.id },
      data: { overall },
    });
  } else {
    await db.healthScoreSnapshot.create({
      data: { organizationId, overall },
    });
  }
}

export const TREND_WINDOW_DAYS = 14;

/**
 * Plain-language description of each part of the formula above, shown under
 * "How the score works" on the Morning Brief. Lives beside the formula so a
 * change to one is reviewed with the other; update both and bump
 * HEALTH_SCORE_ALGORITHM_VERSION together.
 */
export const HEALTH_COMPONENT_METHOD: Record<HealthComponentKey, string> = {
  delivery: 'Share of deliveries not flagged as delayed.',
  inventory: '100, minus 10 for each low-stock event.',
  customer: 'Share of orders without a complaint.',
  financial: 'Share of invoiced value that isn’t overdue.',
  incident: '100, minus 5 for each High or Critical event.',
};

/**
 * Recent daily scores, oldest first, with their dates — so the page can say
 * "since yesterday" only when the previous point really is from yesterday
 * (see lib/brief-format.ts's describeHealthChange). Only non-null values:
 * an insufficient-data day breaks the line rather than being plotted as 0,
 * which would misread as a real score crash.
 */
export async function getHealthScoreHistory(
  organizationId: string,
): Promise<{ overall: number; capturedAt: Date }[]> {
  const since = new Date(Date.now() - TREND_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const snapshots = await db.healthScoreSnapshot.findMany({
    where: {
      organizationId,
      capturedAt: { gte: since },
      overall: { not: null },
    },
    orderBy: { capturedAt: 'asc' },
    select: { overall: true, capturedAt: true },
  });
  return snapshots.map((s) => ({
    overall: s.overall as number,
    capturedAt: s.capturedAt,
  }));
}
