import Link from 'next/link';
import { notFound } from 'next/navigation';

import { buttonVariants } from '@/components/ui/Button';
import { ArrowLeft, Download } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import {
  WINDOW_DAYS,
  dataTypeByKey,
  filledShare,
  formatFileTime,
  gapSentence,
  keyFieldOf,
  withArticle,
  type DataTypeKey,
} from '@/lib/data-sources';
import { getGapCounts, getGapRows } from '@/lib/data-sources-data';
import { db } from '@/lib/db';

const SAMPLE_ROWS = 5;

// What a re-import does today (lib/workflows.ts → normalize.ts): orders are
// updated by Order ID, customers are matched but never updated, and
// deliveries, invoices and complaints are always added as new rows.
const REIMPORT_NOTE: Record<DataTypeKey, string> = {
  orders:
    'a re-import updates orders matched by Order ID, but any deliveries, invoices or complaints in the same file would be added a second time.',
  deliveries:
    'a re-import adds deliveries as new rows rather than updating these, so you’d end up with duplicates.',
  invoices:
    'a re-import adds invoices as new rows rather than updating these, so you’d end up with duplicates.',
  complaints:
    'a re-import adds complaints as new rows rather than updating these, so you’d end up with duplicates.',
  customers:
    'a re-import matches existing customers by ID or email but doesn’t change their details, so the gap would stay.',
  suppliers: 'files can only add supplier names today.',
  inventory: 'stock can’t be imported from a file yet.',
  payments: 'payments can’t be imported from a file yet.',
};

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

// Fix a gap (Figma "Data — Fix a gap"): what's missing, a sample of the rows,
// and the honest ways to deal with it. Re-mapping a past import and a
// corrected re-upload aren't offered — see the note at the bottom.
export default async function DataGapPage({
  params,
}: {
  params: Promise<{ type: string; field: string }>;
}) {
  const { type: typeKey, field } = await params;
  const type = dataTypeByKey(typeKey);
  const keyField = type && keyFieldOf(type, field);
  if (!type || !keyField) notFound();

  const session = await getSession();
  const organizationId = session!.user.organizationId;
  const now = new Date();

  const [counts, table, organization] = await Promise.all([
    getGapCounts(organizationId, type, keyField, now),
    getGapRows(organizationId, type, keyField, now, SAMPLE_ROWS),
    db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    }),
  ]);
  const timeZone = organization?.timezone ?? 'UTC';
  const share = filledShare({ ...counts, field });
  const gap = {
    ...counts,
    field,
    label: keyField.label,
    share: share ?? 1,
  };
  const missingShare =
    counts.applicable > 0
      ? Math.max(1, Math.round((counts.missing / counts.applicable) * 100))
      : 0;
  const aField = withArticle(keyField.label);
  const status = keyField.appliesWhenStatus
    ? `${keyField.appliesWhenStatus} `
    : '';
  const appliesTo = `${status}${counts.applicable === 1 ? type.nounOne : type.noun}`;
  const windowText = type.snapshot
    ? ' in stock today'
    : ` added in the last ${WINDOW_DAYS} days`;

  return (
    <div className="flex max-w-4xl flex-col gap-(--space-8)">
      <Link
        href="/data"
        className="inline-flex items-center gap-(--space-1) self-start rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Your data
      </Link>

      <header className="flex flex-col gap-(--space-2)">
        <p className={KICKER}>{type.label}</p>
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          {counts.missing > 0
            ? gapSentence(type, gap)
            : `No ${type.noun} are missing ${aField}`}
        </h1>
        {counts.missing > 0 ? (
          <>
            <p className="text-(--color-text-secondary) [font:var(--font-body)]">
              That’s {counts.missing.toLocaleString('en-GB')} of{' '}
              {counts.applicable.toLocaleString('en-GB')} {appliesTo}
              {windowText} ({missingShare}%).
              {counts.latestFile &&
                ` The latest ${type.noun} file was ${counts.latestFile.fileName}, ${formatFileTime(counts.latestFile.importedAt, now, timeZone)}.`}
            </p>
            <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              These rows were imported. Figures that need {aField} leave them
              out.
            </p>
          </>
        ) : (
          <p className="text-(--color-text-secondary) [font:var(--font-body)]">
            {counts.applicable > 0
              ? `${counts.applicable === 1 ? `The one ${appliesTo}` : `All ${counts.applicable.toLocaleString('en-GB')} ${appliesTo}`}${windowText} ${counts.applicable === 1 ? 'has' : 'have'} one. Nothing to fix.`
              : `There are no ${status}${type.noun}${windowText}, so there’s nothing to check yet.`}
          </p>
        )}
      </header>

      {table.rows.length > 0 && (
        <section
          aria-labelledby="gap-sample"
          className="flex flex-col gap-(--space-2)"
        >
          <h2 id="gap-sample" className={KICKER}>
            {table.rows.length < counts.missing
              ? `The ${table.rows.length} newest of ${counts.missing.toLocaleString('en-GB')}`
              : `All ${table.rows.length}`}
          </h2>
          <div className="overflow-x-auto rounded-(--radius-md) border border-(--color-border-subtle)">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-(--color-surface-elevated)">
                  {table.headers.map((header) => (
                    <th
                      key={header}
                      scope="col"
                      className="px-(--space-3) py-(--space-2) whitespace-nowrap text-(--color-text-tertiary) [font:var(--font-mono-caption)]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, index) => (
                  <tr
                    key={index}
                    className="border-t border-(--color-border-subtle)"
                  >
                    {row.map((cell, cellIndex) => (
                      <td
                        key={cellIndex}
                        className={
                          cell === null
                            ? 'px-(--space-3) py-(--space-2) whitespace-nowrap text-(--color-high) [font:var(--font-mono-caption)]'
                            : 'px-(--space-3) py-(--space-2) whitespace-nowrap text-(--color-text-primary) [font:var(--font-mono-caption)]'
                        }
                      >
                        {cell === null ? 'empty' : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {counts.missing > 0 && (
        <section
          aria-labelledby="gap-fixes"
          className="flex flex-col gap-(--space-3)"
        >
          <h2 id="gap-fixes" className={KICKER}>
            Ways to deal with it
          </h2>
          <ul className="flex flex-col">
            <li className="flex flex-wrap items-center gap-(--space-3) border-t border-(--color-border-subtle) py-(--space-4)">
              <span className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
                <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
                  Download these rows
                </span>
                <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                  A CSV of every {type.nounOne} missing {aField}, to fill in at
                  the source system.
                </span>
              </span>
              <a
                href={`/data/gaps/${type.key}/${keyField.field}/rows.csv`}
                download
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <Download size={16} aria-hidden="true" />
                Download CSV
              </a>
            </li>
            <li className="flex flex-col gap-(--space-0-5) border-t border-(--color-border-subtle) py-(--space-4)">
              <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
                Leave them out
              </span>
              <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                Nothing to do — this is already what happens. The rows stay in
                OpsLens, figures that need {aField} skip them, and the gap stays
                on Your data until it’s filled or the rows are more than{' '}
                {WINDOW_DAYS} days old.
              </span>
            </li>
          </ul>
          <p className="rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-3) text-(--color-text-tertiary) [font:var(--font-caption)]">
            Why there’s no “upload a corrected file”: {REIMPORT_NOTE[type.key]}{' '}
            Fill the gap at the source so the next file arrives complete.
          </p>
        </section>
      )}
    </div>
  );
}
