import Link from 'next/link';

import { UploadCsvForm } from '@/components/data/UploadCsvForm';
import { buttonVariants } from '@/components/ui/Button';
import {
  Building2,
  MessageSquare,
  Money,
  Package,
  PackageOpen,
  Truck,
  Users,
  type AppIcon,
} from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import {
  WINDOW_DAYS,
  completenessText,
  gapSentence,
  type DataTypeKey,
  type SourceStatus,
} from '@/lib/data-sources';
import type { SourceSummary } from '@/lib/data-sources-data';

const ICON: Record<DataTypeKey, AppIcon> = {
  orders: PackageOpen,
  deliveries: Truck,
  invoices: Money,
  payments: Money,
  complaints: MessageSquare,
  customers: Users,
  suppliers: Building2,
  inventory: Package,
};

const KICKER = 'uppercase [font:var(--font-mono-caption)]';
const MONO = 'text-right tabular-nums! [font:var(--font-figure-caption)]';

/** "51 rows · 100% complete" — the two desktop columns as one line on phones (UX audit m2). */
export function phoneFiguresText(
  totalRows: number,
  completeness: string | null,
): string {
  if (totalRows === 0) return 'No rows yet';
  return completeness
    ? `${rowsText(totalRows)} · ${completeness}`
    : rowsText(totalRows);
}

function rowsText(count: number) {
  return `${count.toLocaleString('en-GB')} ${count === 1 ? 'row' : 'rows'}`;
}

function SourceRow({
  source,
  fileTime,
  canImport,
  attention,
}: {
  source: SourceSummary;
  /** "Today 06:46", formatted by the page in the organization's time zone. */
  fileTime: string | null;
  canImport: boolean;
  attention: boolean;
}) {
  const { type, weakest, status, latestFile, totalRows, throughText } = source;
  const Icon = ICON[type.key];

  let detail: string;
  if (status === 'gap' && weakest) detail = gapSentence(type, weakest);
  else if (status === 'no-file') detail = 'No file yet';
  else if (status === 'not-importable')
    detail = 'Can’t be imported from a file yet';
  else if (throughText)
    // How recent the records are comes first; the file is where they came
    // from. "Through Sun 13 Sept · 95 days old · orders.csv"
    detail = latestFile
      ? `${throughText} · ${latestFile.fileName}`
      : throughText;
  else if (latestFile) detail = `${latestFile.fileName} · ${fileTime}`;
  else detail = 'No file on record';

  const completeness = weakest
    ? completenessText(weakest.share)
    : type.keyFields.length > 0
      ? `No rows in ${WINDOW_DAYS} days`
      : '';

  return (
    <li
      className={cn(
        'flex flex-wrap items-start gap-x-(--space-3) gap-y-(--space-1) border-t border-(--color-border-subtle) py-(--space-3) sm:items-center',
        attention && 'bg-(--color-surface-elevated) px-(--space-4)',
      )}
    >
      <Icon
        size={18}
        aria-hidden="true"
        className="shrink-0 text-(--color-text-secondary)"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
        <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
          {type.label}
        </span>
        <span
          className={cn(
            '[font:var(--font-caption)]',
            status === 'gap' || status === 'no-file' || status === 'out-of-date'
              ? 'text-(--color-high)'
              : 'text-(--color-text-tertiary)',
          )}
        >
          {detail}
        </span>
        {/* Phones hide the two figure columns, so they come back here as
            one line (UX audit m2, Figma 367:449). */}
        <span
          className={cn(
            'tabular-nums! [font:var(--font-figure-caption)] sm:hidden',
            status === 'gap'
              ? 'text-(--color-high)'
              : 'text-(--color-text-secondary)',
          )}
        >
          {phoneFiguresText(totalRows, weakest ? completeness : null)}
        </span>
      </span>
      <span
        className={cn(
          MONO,
          'hidden w-(--space-36) sm:block',
          status === 'gap'
            ? 'text-(--color-high)'
            : 'text-(--color-text-secondary)',
        )}
      >
        {completeness}
      </span>
      <span
        className={cn(
          MONO,
          'hidden w-(--space-24) text-(--color-text-tertiary) sm:block',
        )}
      >
        {totalRows > 0 ? rowsText(totalRows) : '— rows'}
      </span>
      {/* On phones a fix button gets its own full-width line; an upload
          link sits beside the name (UX audit m2). */}
      <span
        className={cn(
          'flex justify-end sm:w-(--space-36) sm:pl-0',
          status === 'gap' ? 'w-full pl-(--space-7)' : 'shrink-0',
        )}
      >
        {status === 'gap' && weakest ? (
          <Link
            href={`/data/gaps/${type.key}/${weakest.field}`}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              'w-full sm:w-auto',
            )}
          >
            Fix {weakest.missing.toLocaleString('en-GB')}{' '}
            {weakest.missing === 1 ? 'row' : 'rows'}
          </Link>
        ) : canImport &&
          (status === 'no-file' ||
            status === 'out-of-date' ||
            status === 'up-to-date') ? (
          <UploadCsvForm
            variant="link"
            label={status === 'no-file' ? 'Upload first file' : 'Upload new'}
          />
        ) : null}
      </span>
    </li>
  );
}

const GROUPS: {
  title: string;
  statuses: SourceStatus[];
  attention?: boolean;
  /** An amber heading without the highlighted rows. */
  warn?: boolean;
  note?: string;
}[] = [
  { title: 'Needs attention', statuses: ['gap', 'no-file'], attention: true },
  { title: 'Out of date', statuses: ['out-of-date'], warn: true },
  { title: 'Current', statuses: ['up-to-date'] },
  {
    title: 'Not from files yet',
    statuses: ['not-importable'],
    note: 'CSV mapping doesn’t cover these yet, so they only change through other records.',
  },
];

/**
 * Data Sources (Figma 71:526): every kind of record OpsLens keeps, grouped
 * by whether it needs attention, then by whether its records are out of date
 * (lib/data-through.ts). Completeness is the weakest key field in the 30
 * days up to its newest row — see lib/data-sources.ts for the definition.
 */
export function SourceList({
  sources,
  fileTimes,
  canImport,
}: {
  sources: SourceSummary[];
  fileTimes: Map<string, string>;
  canImport: boolean;
}) {
  return (
    <div className="flex flex-col gap-(--space-6)">
      {GROUPS.map((group) => {
        const items = sources.filter((s) => group.statuses.includes(s.status));
        if (items.length === 0) return null;
        const id = `sources-${group.statuses[0]}`;
        return (
          <section key={group.title} aria-labelledby={id}>
            <h2
              id={id}
              className={cn(
                KICKER,
                'pb-(--space-2)',
                group.attention || group.warn
                  ? 'text-(--color-high)'
                  : 'text-(--color-text-tertiary)',
              )}
            >
              {group.title} · {items.length}
            </h2>
            <ul
              className={cn(
                group.attention && 'overflow-hidden rounded-(--radius-md)',
              )}
            >
              {items.map((source) => (
                <SourceRow
                  key={source.type.key}
                  source={source}
                  fileTime={
                    source.latestFile
                      ? (fileTimes.get(source.latestFile.id) ?? null)
                      : null
                  }
                  canImport={canImport}
                  attention={Boolean(group.attention)}
                />
              ))}
            </ul>
            {group.note && (
              <p className="pt-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
                {group.note}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
