import Link from 'next/link';
import { notFound } from 'next/navigation';

import { MappingReviewForm } from '@/components/data/MappingReviewForm';
import { StatusPoller } from '@/components/data/StatusPoller';
import { buttonVariants } from '@/components/ui/Button';
import { ArrowLeft, CheckCircle2, Loader2 } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { DATA_IMPORT_STAGE_LABEL } from '@/lib/data-import-labels';
import { db } from '@/lib/db';

const ACTIVE_STATUSES = new Set(['Uploaded', 'Validating', 'Processing']);

const STEPS = ['Upload', 'Map columns', 'Import'] as const;

/** Index of the step in progress; STEPS.length once everything is done. */
function currentStep(status: string): number {
  switch (status) {
    case 'Uploaded':
    case 'Validating':
      return 0;
    case 'MappingPending':
      return 1;
    case 'Processing':
      return 2;
    case 'Failed':
      return -1;
    default:
      return STEPS.length;
  }
}

function Steps({ status, failedAt }: { status: string; failedAt: number }) {
  const current = status === 'Failed' ? failedAt : currentStep(status);
  return (
    <ol className="flex flex-wrap items-center gap-x-(--space-4) gap-y-(--space-1)">
      {STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        const failed = status === 'Failed' && index === failedAt;
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'inline-flex items-center gap-(--space-1-5) [font:var(--font-label-md)]',
              failed
                ? 'text-(--color-critical)'
                : active
                  ? 'text-(--color-text-primary)'
                  : done
                    ? 'text-(--color-text-secondary)'
                    : 'text-(--color-text-tertiary)',
            )}
          >
            {done ? (
              <CheckCircle2
                size={16}
                aria-hidden="true"
                className="text-(--color-success)"
              />
            ) : (
              <span
                aria-hidden="true"
                className={cn(
                  'inline-flex size-(--space-4) items-center justify-center rounded-full border [font:var(--font-mono-caption)]',
                  active || failed
                    ? 'border-current'
                    : 'border-(--color-border-subtle)',
                )}
              >
                {index + 1}
              </span>
            )}
            {label}
            {done && <span className="sr-only"> (done)</span>}
            {failed && <span className="sr-only"> (failed)</span>}
          </li>
        );
      })}
    </ol>
  );
}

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

// Import a file (Figma "Data — Map columns"): Upload → Map columns → Import.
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
        <Steps status={dataImport.status} failedAt={failedAt} />
        <h1 className="break-all text-(--color-text-primary) [font:var(--font-h1)]">
          {dataImport.status === 'MappingPending'
            ? 'Check where each column goes'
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
              ? `${dataImport.fileName} · ${(dataImport.recordsDetected ?? 0).toLocaleString('en-GB')} rows, ${mappings.length} columns. Nothing is imported until you continue.`
              : (DATA_IMPORT_STAGE_LABEL[dataImport.status] ??
                dataImport.status)}
          </p>
        </div>
      </header>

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
