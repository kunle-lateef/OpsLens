import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ImportReviewActions } from '@/components/data/ImportReview';
import { ImportSteps } from '@/components/data/ImportSteps';
import { MappingReviewForm } from '@/components/data/MappingReviewForm';
import { StatusPoller } from '@/components/data/StatusPoller';
import { buttonVariants } from '@/components/ui/Button';
import { ArrowLeft, Loader2 } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { DATA_IMPORT_STAGE_LABEL } from '@/lib/data-import-labels';
import { buildImportPlan } from '@/lib/data-import/import-plan';
import {
  rowList,
  summariseImportPlan,
  type ImportReview,
} from '@/lib/data-import/review';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';

const ACTIVE_STATUSES = new Set(['Uploaded', 'Validating', 'Processing']);

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-(--space-0-5)">
      <dt className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
        {label}
      </dt>
      <dd className="text-(--color-text-primary) tabular-nums [font:var(--font-h2)]">
        {value}
      </dd>
    </div>
  );
}

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

/**
 * Runs the import's own plan without writing, so the review shows the
 * numbers the import will produce. Null when the file can't be read.
 */
async function loadReview(dataImport: {
  id: string;
  organizationId: string;
  fileUrl: string;
}): Promise<ImportReview | null> {
  try {
    let n = 0;
    const { rowCount, plan } = await buildImportPlan(
      dataImport,
      new Date(),
      () => `review-${(n += 1)}`,
    );
    return summariseImportPlan(rowCount, plan);
  } catch (error) {
    logger.error('data_import.review_failed', {
      dataImportId: dataImport.id,
      error: String(error),
    });
    return null;
  }
}

function ReviewStep({
  dataImportId,
  review,
}: {
  dataImportId: string;
  review: ImportReview;
}) {
  const fmt = (n: number) => n.toLocaleString('en-GB');
  return (
    <section className="flex flex-col gap-(--space-6)">
      <div
        className={cn(
          'grid gap-(--space-8)',
          (review.rowsOnExistingOrders > 0 || review.unreadable.length > 0) &&
            'lg:grid-cols-[minmax(0,1fr)_18rem]',
        )}
      >
        <div className="flex flex-col gap-(--space-6)">
          <dl className="grid grid-cols-3 rounded-(--radius-lg) border border-(--color-border-subtle)">
            {[
              ['rows in file', review.rows, false],
              ['will import', review.willImport, false],
              ['will be skipped', review.willSkip, review.willSkip > 0],
            ].map(([label, value, warn], i) => (
              <div
                key={label as string}
                className={cn(
                  'flex flex-col-reverse gap-(--space-0-5) px-(--space-4) py-(--space-3)',
                  i > 0 && 'border-l border-(--color-border-subtle)',
                )}
              >
                <dt className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                  {label as string}
                </dt>
                <dd
                  className={cn(
                    'tabular-nums [font:var(--font-h2)]',
                    warn
                      ? 'text-(--color-high)'
                      : 'text-(--color-text-primary)',
                  )}
                >
                  {fmt(value as number)}
                </dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="review-added">
            <h2 id="review-added" className={cn(KICKER, 'pb-(--space-1)')}>
              What gets added
            </h2>
            <dl>
              {review.added.map((row) => (
                <div
                  key={row.label}
                  className="flex items-baseline justify-between gap-(--space-3) border-t border-(--color-border-subtle) py-(--space-2)"
                >
                  <dt className="text-(--color-text-secondary) [font:var(--font-body)]">
                    {row.label}
                  </dt>
                  <dd className="text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {review.skipped.length > 0 && (
            <section aria-labelledby="review-skipped">
              <h2
                id="review-skipped"
                className={cn(KICKER, 'pb-(--space-1) text-(--color-high)')}
              >
                Will be skipped · {fmt(review.willSkip)}
              </h2>
              <ul>
                {review.skipped.map((group) => (
                  <li
                    key={group.reason}
                    className="flex flex-wrap items-baseline justify-between gap-x-(--space-4) gap-y-(--space-1) border-t border-(--color-border-subtle) py-(--space-2)"
                  >
                    <span className="text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]">
                      {rowList(group.rows)}
                    </span>
                    <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                      {group.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {(review.rowsOnExistingOrders > 0 || review.unreadable.length > 0) && (
          <aside
            aria-labelledby="review-check"
            className="flex flex-col gap-(--space-3)"
          >
            <h2 id="review-check" className={KICKER}>
              Check before you import
            </h2>
            {review.rowsOnExistingOrders > 0 && (
              <div className="flex flex-col gap-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-4)">
                <p className="text-(--color-high) [font:var(--font-label-md)]">
                  {fmt(review.rowsOnExistingOrders)}{' '}
                  {review.rowsOnExistingOrders === 1
                    ? 'row is an order'
                    : 'rows are orders'}{' '}
                  OpsLens already has
                </p>
                <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
                  Their details will be updated, and their deliveries, invoices
                  and complaints added again. If this file overlaps an earlier
                  upload, that means duplicates.
                </p>
              </div>
            )}
            {review.unreadable.map((u) => (
              <div
                key={u.label}
                className="flex flex-col gap-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-4)"
              >
                <p className="text-(--color-text-primary) [font:var(--font-label-md)]">
                  {fmt(u.count)} “{u.label}”{' '}
                  {u.count === 1 ? 'value isn’t' : 'values aren’t'}{' '}
                  {/date/i.test(u.label) ? 'dates' : 'numbers'}
                </p>
                <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
                  For example “{u.example}”.{' '}
                  {u.count === 1 ? 'That row imports' : 'Those rows import'}{' '}
                  with the value left blank.
                </p>
              </div>
            ))}
          </aside>
        )}
      </div>

      <ImportReviewActions
        dataImportId={dataImportId}
        willImport={review.willImport}
      />
    </section>
  );
}

// Import a file: Choose a file → Map columns → Review (UX audit item 6).
export default async function DataImportDetailPage({
  params,
}: {
  params: Promise<{ importId: string }>;
}) {
  const { importId } = await params;
  const session = await getSession();

  const dataImport = await db.dataImport.findFirst({
    where: { id: importId, organizationId: session!.user.organizationId },
  });
  if (!dataImport) notFound();

  if (dataImport.status === 'Cancelled') {
    return (
      <div className="flex max-w-4xl flex-col gap-(--space-6)">
        <Link
          href="/data"
          className="inline-flex items-center gap-(--space-1) self-start rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Your data
        </Link>
        <h1 className="break-all text-(--color-text-primary) [font:var(--font-h1)]">
          {dataImport.fileName}
        </h1>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          This import was cancelled before anything was imported, and the file
          was deleted. It didn’t count toward this month’s imports.
        </p>
      </div>
    );
  }

  const review =
    dataImport.status === 'ReadyToImport' ? await loadReview(dataImport) : null;

  const mappings =
    dataImport.status === 'MappingPending'
      ? await db.dataMapping.findMany({
          where: { dataImportId: importId },
          orderBy: { createdAt: 'asc' },
        })
      : [];

  // A failure before mapping means the file couldn't be read; after it, the
  // import itself failed.
  const failedAt =
    dataImport.status === 'Failed'
      ? (await db.dataMapping.count({
          where: { dataImportId: importId, confirmedByUser: true },
        })) > 0
        ? 2
        : 0
      : -1;

  const finished =
    dataImport.status === 'Completed' ||
    dataImport.status === 'PartiallyCompleted';

  return (
    <div className="flex max-w-4xl flex-col gap-(--space-8)">
      <StatusPoller status={dataImport.status} />

      <Link
        href="/data"
        className="inline-flex items-center gap-(--space-1) self-start rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Your data
      </Link>

      <header className="flex flex-col gap-(--space-3)">
        <ImportSteps status={dataImport.status} failedAt={failedAt} />
        <h1 className="break-all text-(--color-text-primary) [font:var(--font-h1)]">
          {dataImport.status === 'MappingPending'
            ? 'Check where each column goes'
            : dataImport.status === 'ReadyToImport' && review
              ? review.willImport > 0
                ? `Ready to import ${review.willImport.toLocaleString('en-GB')} ${review.willImport === 1 ? 'row' : 'rows'}`
                : 'Nothing in this file can be imported'
              : dataImport.fileName}
        </h1>
        <div className="flex items-center gap-(--space-2)">
          {ACTIVE_STATUSES.has(dataImport.status) && (
            <Loader2
              size={14}
              aria-hidden="true"
              className="animate-spin text-(--color-brand-accent) motion-reduce:animate-none"
            />
          )}
          <p
            role="status"
            className="text-(--color-text-secondary) [font:var(--font-body)]"
          >
            {dataImport.status === 'MappingPending'
              ? `${dataImport.fileName} · ${(dataImport.recordsDetected ?? 0).toLocaleString('en-GB')} rows, ${mappings.length} columns. Nothing is imported until you review it.`
              : dataImport.status === 'ReadyToImport'
                ? review
                  ? `${dataImport.fileName} · ${review.rows.toLocaleString('en-GB')} rows. OpsLens ran this import without saving anything, so these are the import’s own numbers.`
                  : `${dataImport.fileName} couldn’t be read for the review.`
                : (DATA_IMPORT_STAGE_LABEL[dataImport.status] ??
                  dataImport.status)}
          </p>
        </div>
      </header>

      {dataImport.status === 'ReadyToImport' &&
        (review ? (
          <ReviewStep dataImportId={dataImport.id} review={review} />
        ) : (
          <section className="flex flex-col gap-(--space-3) rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-4)">
            <p className="text-(--color-text-secondary) [font:var(--font-body)]">
              OpsLens couldn’t read the file again to count what it would
              import. Reload to try again, or cancel and upload it again.
            </p>
            <ImportReviewActions
              dataImportId={dataImport.id}
              willImport={null}
            />
          </section>
        ))}

      {dataImport.status === 'MappingPending' && (
        <MappingReviewForm
          dataImportId={dataImport.id}
          rowCount={dataImport.recordsDetected}
          mappings={mappings.map((m) => ({
            id: m.id,
            sourceField: m.sourceField,
            targetEntity: m.targetEntity,
            targetField: m.targetField,
            confidence: m.confidence,
            sampleValues: Array.isArray(m.sampleValues)
              ? m.sampleValues.filter((v): v is string => typeof v === 'string')
              : [],
            emptyCount: m.emptyCount,
            confirmedByUser: m.confirmedByUser,
          }))}
        />
      )}

      {finished && (
        <section className="flex flex-col gap-(--space-6)">
          <dl className="grid grid-cols-2 gap-(--space-6) sm:grid-cols-4">
            <Stat
              label="Rows in file"
              value={(dataImport.recordsDetected ?? 0).toLocaleString('en-GB')}
            />
            <Stat
              label="Imported"
              value={(dataImport.recordsImported ?? 0).toLocaleString('en-GB')}
            />
            <Stat
              label="Skipped"
              value={(dataImport.recordsRejected ?? 0).toLocaleString('en-GB')}
            />
            <Stat
              label="Data quality"
              value={
                dataImport.qualityScore !== null
                  ? `${Math.round(dataImport.qualityScore * 100)}%`
                  : '—'
              }
            />
          </dl>
          {dataImport.errorSummary && (
            <div className="flex flex-col gap-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-4)">
              <p className="text-(--color-high) [font:var(--font-label-md)]">
                Why rows were skipped
              </p>
              <pre className="whitespace-pre-wrap text-(--color-text-secondary) [font:var(--font-mono-caption)]">
                {dataImport.errorSummary}
              </pre>
            </div>
          )}
          <Link
            href="/data"
            className={cn(
              buttonVariants({ variant: 'secondary' }),
              'self-start',
            )}
          >
            See completeness on Your data
          </Link>
        </section>
      )}

      {dataImport.status === 'Failed' && (
        <section className="flex flex-col gap-(--space-2) rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-4)">
          <p className="text-(--color-critical) [font:var(--font-label-md)]">
            {failedAt === 0
              ? 'This file couldn’t be read'
              : 'This import didn’t finish'}
          </p>
          <p className="text-(--color-text-secondary) [font:var(--font-body)]">
            {dataImport.errorSummary ?? 'No reason was recorded.'}
          </p>
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            {failedAt === 0
              ? 'Nothing was imported. Check the file is a comma-separated CSV with a header row, then upload it again.'
              : 'Some rows may already be in OpsLens. Uploading the same file again would add deliveries, invoices and complaints a second time.'}
          </p>
        </section>
      )}
    </div>
  );
}
