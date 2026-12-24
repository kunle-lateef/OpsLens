import { defineHook, FatalError } from 'workflow';
import { db } from '@/lib/db';
import { readBlobText } from '@/lib/storage';
import { parseCsvText, CsvParseError } from '@/lib/data-import/csv';
import { suggestMapping } from '@/lib/data-import/suggest-mapping';
import { profileColumns } from '@/lib/data-import/column-profile';
import { buildImportPlan } from '@/lib/data-import/import-plan';
import { track } from '@/lib/analytics';
import { logger } from '@/lib/logger';
import { detectInsights } from '@/lib/intelligence/detect-insights';
import { explainRootCause } from '@/lib/intelligence/explain-root-cause';
import {
  createIssueFromInsight,
  type CreateIssueResult,
} from '@/lib/intelligence/create-issue-from-insight';
import { generateRecommendations } from '@/lib/intelligence/generate-recommendations';
import { recomputeHealthScore } from '@/lib/health-score';
import { writeAutomaticWeeklyReport } from '@/lib/intelligence/generate-weekly-report';
import { notifyWeeklyReport } from '@/lib/weekly-report-schedule';

// Vercel Workflow definitions and trigger functions for ingestion and
// intelligence — see architecture.md's Directory Layout and Tech Stack.
// The pipeline stages below follow architecture.md's AI Processing section
// exactly: Upload -> Validate -> Map -> Normalize -> Calculate Metrics ->
// Detect Insights -> Explain Root Cause -> Generate Recommendations.
//
// Each stage's actual logic lives in lib/intelligence/*.ts as a plain
// function with no Workflow SDK dependency (see that directory's
// analyze-organization.ts) — the step wrappers below exist so each AI call
// (and its DB writes) gets its own checkpoint and independent retry
// boundary, per architecture.md's "each is a distinct, independently
// retryable Claude API call within the same Vercel Workflow run." Any
// side-effecting call made directly inside a 'use workflow' function
// (rather than through a 'use step' wrapper) isn't checkpointed and could
// re-run on replay — every DB write below is wrapped for that reason, not
// just the ones that happen to call Claude.

/**
 * What the user decided once the import was reviewed (UX audit item 6),
 * sent by app/(dashboard)/data/actions.ts. Mapping and going back to it
 * only change the import's status, so the run waits here through both and
 * is resumed once, with "import" or "cancel". A payload without an action is
 * the older mapping confirmation, which meant "import".
 */
export const importDecisionHook = defineHook<
  { action: 'import' | 'cancel' } | { confirmed: true }
>();

async function markFailed(dataImportId: string, message: string) {
  await db.dataImport.update({
    where: { id: dataImportId },
    data: { status: 'Failed', errorSummary: message, completedAt: new Date() },
  });
}

// --- Step: Validate + suggest mappings (Upload -> Validate -> the suggestion half of Map) ---
// Returns organizationId so the workflow body never needs its own direct
// Prisma call — Prisma depends on Node-native modules, which the Workflow
// SDK's compiler rejects anywhere in a 'use workflow' function's own scope
// (only step functions get full Node runtime access) — see
// https://useworkflow.dev/err/node-js-module-in-workflow.
async function validateAndSuggestMappings(
  dataImportId: string,
): Promise<{ organizationId: string }> {
  'use step';

  const dataImport = await db.dataImport.findUniqueOrThrow({
    where: { id: dataImportId },
  });
  await db.dataImport.update({
    where: { id: dataImportId },
    data: { status: 'Validating', startedAt: new Date() },
  });

  let parsed;
  try {
    const content = await readBlobText(dataImport.fileUrl);
    parsed = parseCsvText(content);
  } catch (error) {
    const message =
      error instanceof CsvParseError
        ? error.message
        : 'This file could not be read.';
    await markFailed(dataImportId, message);
    // Malformed content will never parse differently on retry — see the
    // Workflow SDK's FatalError docs: skip the automatic retry loop.
    throw new FatalError(message);
  }

  await db.dataImport.update({
    where: { id: dataImportId },
    data: { recordsDetected: parsed.rows.length },
  });

  // One DataMapping row per detected column, with a deterministic suggested
  // target — see lib/data-import/suggest-mapping.ts. The user reviews and
  // confirms these before import; AI-suggested (here, rule-suggested)
  // mappings never silently overwrite a user-confirmed one — see
  // architecture.md's Data Flow section.
  // Sample values and empty counts per column, for the Map columns step's
  // examples and quality preview — see lib/data-import/column-profile.ts.
  const profiles = profileColumns(parsed.headers, parsed.rows);
  await db.$transaction(
    parsed.headers.map((header) => {
      const suggestion = suggestMapping(header);
      return db.dataMapping.create({
        data: {
          dataImportId,
          sourceField: header,
          targetEntity: suggestion?.entity ?? null,
          targetField: suggestion?.field ?? null,
          confidence: suggestion?.confidence ?? null,
          confirmedByUser: false,
          sampleValues: profiles[header].sampleValues,
          emptyCount: profiles[header].emptyCount,
        },
      });
    }),
  );

  await db.dataImport.update({
    where: { id: dataImportId },
    data: { status: 'MappingPending' },
  });

  return { organizationId: dataImport.organizationId };
}

// --- Step: Normalize (Normalize) ---
// Bulk-reads what already exists, hands it to the pure planner in
// lib/data-import/normalize.ts, then bulk-writes the result — see that
// file's header comment for why this replaced a one-row-at-a-time loop of
// findFirst/create calls (a real performance bug on a large CSV, found and
// flagged during the Phase 7 pass, fixed here).
async function normalizeImportedData(dataImportId: string) {
  'use step';

  const dataImport = await db.dataImport.findUniqueOrThrow({
    where: { id: dataImportId },
  });
  await db.dataImport.update({
    where: { id: dataImportId },
    data: { status: 'Processing' },
  });

  const { plan } = await buildImportPlan(dataImport, new Date(), () =>
    crypto.randomUUID(),
  );

  // Every id below was generated by planNormalization itself, so these
  // writes need no RETURNING/re-fetch — and the order matters: orders must
  // exist before deliveries/complaints that reference orderId, and
  // deliveries/invoices/complaints must exist before the events that
  // reference their entityId.
  if (plan.customersToCreate.length > 0) {
    await db.customer.createMany({ data: plan.customersToCreate });
  }
  if (plan.warehousesToCreate.length > 0) {
    await db.warehouse.createMany({ data: plan.warehousesToCreate });
  }
  if (plan.suppliersToCreate.length > 0) {
    await db.supplier.createMany({ data: plan.suppliersToCreate });
  }
  if (plan.ordersToCreate.length > 0) {
    await db.order.createMany({ data: plan.ordersToCreate });
  }
  // Orders that already existed before this import need a per-row update —
  // each one's new values differ, so this can't be a single batched
  // statement without raw SQL (see security.md's SQL Injection section on
  // why that's off the table). This is the one part of the pipeline that
  // still scales with row count, but only for rows that re-touch a
  // previously-imported order, not for a fresh import's full row count.
  for (const { id, data } of plan.ordersToUpdate) {
    await db.order.update({ where: { id }, data });
  }
  if (plan.deliveriesToCreate.length > 0) {
    await db.delivery.createMany({ data: plan.deliveriesToCreate });
  }
  if (plan.invoicesToCreate.length > 0) {
    await db.invoice.createMany({ data: plan.invoicesToCreate });
  }
  if (plan.complaintsToCreate.length > 0) {
    await db.complaint.createMany({ data: plan.complaintsToCreate });
  }
  if (plan.eventsToCreate.length > 0) {
    await db.operationalEvent.createMany({ data: plan.eventsToCreate });
  }

  const { imported, rejected, errors } = plan;
  const rowCount = imported + rejected;
  const qualityScore = rowCount > 0 ? imported / rowCount : 0;
  const status =
    imported === 0
      ? 'Failed'
      : rejected > 0
        ? 'PartiallyCompleted'
        : 'Completed';

  await db.dataImport.update({
    where: { id: dataImportId },
    data: {
      status,
      recordsImported: imported,
      recordsRejected: rejected,
      qualityScore,
      errorSummary: errors.length > 0 ? errors.join('\n') : null,
      completedAt: new Date(),
    },
  });

  logger.info('data_import.normalized', { dataImportId, imported, rejected });
}

// --- Step: Calculate Metrics ---
async function calculateMetrics(dataImportId: string) {
  'use step';

  const dataImport = await db.dataImport.findUniqueOrThrow({
    where: { id: dataImportId },
  });
  const events = await db.operationalEvent.findMany({
    where: {
      organizationId: dataImport.organizationId,
      sourceId: dataImportId,
    },
  });

  if (events.length === 0) return;

  const periodStart = new Date(
    Math.min(...events.map((e) => e.timestamp.getTime())),
  );
  const periodEnd = new Date(
    Math.max(...events.map((e) => e.timestamp.getTime())),
  );

  const deliveryDelays = events.filter((e) => e.type === 'DELIVERY_DELAYED');
  const overdueInvoices = events.filter((e) => e.type === 'INVOICE_OVERDUE');
  const complaints = events.filter((e) => e.type === 'COMPLAINT_CREATED');

  const metrics = [
    {
      name: 'Delivery delay count',
      key: 'delivery_delay_count',
      value: deliveryDelays.length,
      unit: 'count',
    },
    {
      name: 'Invoice overdue amount',
      key: 'invoice_overdue_amount',
      value: overdueInvoices.reduce((sum, e) => sum + (e.value ?? 0), 0),
      unit: 'currency',
    },
    {
      name: 'Complaint count',
      key: 'complaint_count',
      value: complaints.length,
      unit: 'count',
    },
  ].filter((m) => m.value > 0);

  if (metrics.length === 0) return;

  await db.$transaction(
    metrics.map((metric) =>
      db.metric.create({
        data: {
          organizationId: dataImport.organizationId,
          name: metric.name,
          key: metric.key,
          value: metric.value,
          unit: metric.unit,
          periodStart,
          periodEnd,
          source: `DataImport:${dataImportId}`,
        },
      }),
    ),
  );
}

// --- Step: Detect Insights (AI stage 1) ---
async function detectInsightsStep(organizationId: string): Promise<string[]> {
  'use step';
  return detectInsights(organizationId);
}

// --- Step: Explain Root Cause (AI stage 2) + deterministic Issue creation ---
// Combined into one step: Issue creation is a quick deterministic operation
// sandwiched between two AI calls, not expensive or fallible enough on its
// own to need a separate retry boundary from the root-cause call it
// depends on. createIssueFromInsight is idempotent, so a retried step
// doesn't create a duplicate Issue.
async function explainAndPrioritizeStep(
  insightId: string,
): Promise<CreateIssueResult> {
  'use step';
  await explainRootCause(insightId);
  return createIssueFromInsight(insightId);
}

// --- Step: Generate Recommendations (AI stage 3) ---
async function generateRecommendationsStep(issueId: string): Promise<void> {
  'use step';
  await generateRecommendations(issueId);
}

// --- Step: recompute + cache the Health Score ---
async function recomputeHealthScoreStep(organizationId: string): Promise<void> {
  'use step';
  await recomputeHealthScore(organizationId);
}

// --- Workflow: orchestrates the pipeline stages above ---
export async function ingestDataImportWorkflow(dataImportId: string) {
  'use workflow';

  let organizationId: string;
  try {
    ({ organizationId } = await validateAndSuggestMappings(dataImportId));
  } catch {
    // Already marked Failed with a user-facing errorSummary inside the step
    // — nothing more to do. A single stage's failure produces a
    // partially-completed run rather than crashing the whole pipeline, per
    // architecture.md's AI Processing section.
    return;
  }

  const hook = importDecisionHook.create({ token: dataImportId });
  const payload = await hook;
  const decision = 'action' in payload ? payload.action : 'import';
  // Cancelled: the action already marked it and deleted the file.
  if (decision === 'cancel') return;

  await normalizeImportedData(dataImportId);
  await calculateMetrics(dataImportId);

  track('dataset_imported', { dataImportId });

  // Detect Insights -> Explain Root Cause -> Generate Recommendations —
  // stage 1 runs first and blocks stages 2 and 3, since both reference an
  // Insight/Issue foreign key that doesn't exist until stage 1 persists it.
  // A schema-validation failure or AI-call failure on one insight doesn't
  // block the others — each lib/intelligence/*.ts function already handles
  // its own failure by logging and returning early, never throwing past
  // its step boundary.
  const insightIds = await detectInsightsStep(organizationId);
  for (const insightId of insightIds) {
    const result = await explainAndPrioritizeStep(insightId);
    // Only generate Recommendations for a newly-created Issue — see
    // create-issue-from-insight.ts's CreateIssueResult doc comment.
    if (result?.isNew) {
      await generateRecommendationsStep(result.issueId);
    }
  }

  await recomputeHealthScoreStep(organizationId);
}

// --- Automatic weekly report ---
async function writeWeeklyReportStep(
  organizationId: string,
  start: string,
  end: string,
): Promise<string> {
  'use step';
  return writeAutomaticWeeklyReport(organizationId, {
    start: new Date(start),
    end: new Date(end),
  });
}
// A draft that fails its checks isn't saved; it's tried once more.
writeWeeklyReportStep.maxRetries = 1;

async function notifyWeeklyReportStep(
  organizationId: string,
  start: string,
  end: string,
  reportId: string | null,
): Promise<void> {
  'use step';
  await notifyWeeklyReport(
    organizationId,
    { start: new Date(start), end: new Date(end) },
    reportId,
  );
}

/**
 * Writes one workspace's report for a finished week and tells the
 * workspace, whether or not it worked. Started by the daily cron through
 * lib/weekly-report-schedule.ts. Dates are ISO strings.
 */
export async function weeklyReportWorkflow(
  organizationId: string,
  start: string,
  end: string,
) {
  'use workflow';

  let reportId: string | null = null;
  try {
    reportId = await writeWeeklyReportStep(organizationId, start, end);
  } catch {
    // Already logged by generateWeeklyReport; the notice below says so.
  }
  await notifyWeeklyReportStep(organizationId, start, end, reportId);
}
