import { RoleName } from '@prisma/client';
import Link from 'next/link';

import { SourceList } from '@/components/data/SourceList';
import { UploadCsvForm } from '@/components/data/UploadCsvForm';
import { EmptyState } from '@/components/ui/EmptyState';
import { Database } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import { hasMinimumRole } from '@/lib/authz';
import { DATA_IMPORT_STATUS_LABEL } from '@/lib/data-import-labels';
import { DATA_TYPES, WINDOW_DAYS, formatFileTime } from '@/lib/data-sources';
import { STALE_AFTER_DAYS } from '@/lib/data-through';
import { getRecentImports, getSourceSummaries } from '@/lib/data-sources-data';
import { db } from '@/lib/db';

// Data Sources (Figma "Data — Sources", 71:526): each kind of record, how
// complete it is, and what to do about a gap — then the recent uploads.
const getOrgTimeZone = (organizationId: string) =>
  db.organization
    .findUnique({ where: { id: organizationId }, select: { timezone: true } })
    .then((o) => o?.timezone ?? 'UTC');

/**
 * What an upload did, for the Recent uploads list: "211 added · 3 skipped"
 * once finished (UX audit item 6), otherwise its status.
 */
function uploadOutcome(upload: {
  status: string;
  recordsImported: number | null;
  recordsRejected: number | null;
}): string {
  if (
    (upload.status === 'Completed' || upload.status === 'PartiallyCompleted') &&
    upload.recordsImported !== null
  ) {
    const parts = [`${upload.recordsImported.toLocaleString('en-GB')} added`];
    if (upload.recordsRejected) {
      parts.push(`${upload.recordsRejected.toLocaleString('en-GB')} skipped`);
    }
    return parts.join(' · ');
  }
  return DATA_IMPORT_STATUS_LABEL[upload.status] ?? upload.status;
}

export default async function DataPage() {
  const session = await getSession();
  const organizationId = session!.user.organizationId;
  const canImport = hasMinimumRole(session!.user.roleName, RoleName.Analyst);
  const now = new Date();

  const [sources, recent, organization] = await Promise.all([
    getOrgTimeZone(organizationId).then((tz) =>
      getSourceSummaries(organizationId, now, tz),
    ),
    getRecentImports(organizationId),
    db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    }),
  ]);
  const timeZone = organization?.timezone ?? 'UTC';

  const fileTimes = new Map<string, string>();
  for (const source of sources) {
    if (source.latestFile) {
      fileTimes.set(
        source.latestFile.id,
        formatFileTime(source.latestFile.importedAt, now, timeZone),
      );
    }
  }

  const withRecords = sources.filter((s) => s.totalRows > 0).length;
  const lastFile = recent.find((r) =>
    ['Completed', 'PartiallyCompleted'].includes(r.status),
  );
  const summary = [
    `${DATA_TYPES.length} data types · ${withRecords} with records`,
    lastFile
      ? `last file imported ${formatFileTime(lastFile.createdAt, now, timeZone)}`
      : 'no files imported yet',
  ].join(' · ');

  return (
    <div className="flex max-w-5xl flex-col gap-(--space-8)">
      <header className="flex flex-wrap items-center gap-(--space-3)">
        <div className="flex flex-1 flex-col gap-(--space-1)">
          <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
            Your data
          </h1>
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            {summary}
          </p>
        </div>
        {canImport && <UploadCsvForm />}
      </header>

      {withRecords === 0 && recent.length === 0 ? (
        <EmptyState
          icon={Database}
          title="No data yet"
          description="Upload a CSV export of your orders, deliveries, invoices or complaints. OpsLens suggests how each column maps, and you confirm it before anything is imported."
          action={canImport ? <UploadCsvForm /> : undefined}
        />
      ) : (
        <>
          <SourceList
            sources={sources}
            fileTimes={fileTimes}
            canImport={canImport}
          />
          <p className="-mt-(--space-4) text-(--color-text-tertiary) [font:var(--font-caption)]">
            Completeness is the share of rows added in the {WINDOW_DAYS} days up
            to each type’s newest row with each key field filled, shown for the
            weakest field. Records count as out of date after {STALE_AFTER_DAYS}{' '}
            days.
          </p>
        </>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="recent-uploads">
          <h2
            id="recent-uploads"
            className="pb-(--space-2) text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]"
          >
            Recent uploads
          </h2>
          <ul>
            {recent.map((upload) => (
              <li
                key={upload.id}
                className="border-t border-(--color-border-subtle)"
              >
                <Link
                  href={`/data/${upload.id}`}
                  className="flex flex-wrap items-baseline gap-x-(--space-3) py-(--space-3) hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 truncate text-(--color-text-primary) [font:var(--font-body)]">
                    {upload.fileName}
                  </span>
                  <span
                    className={
                      upload.status === 'MappingPending' ||
                      upload.status === 'ReadyToImport' ||
                      upload.status === 'Failed'
                        ? 'text-(--color-high) [font:var(--font-caption)]'
                        : 'text-(--color-text-secondary) [font:var(--font-caption)]'
                    }
                  >
                    {uploadOutcome(upload)}
                  </span>
                  <span className="w-(--space-28) text-right text-(--color-text-tertiary) [font:var(--font-caption)]">
                    {formatFileTime(upload.createdAt, now, timeZone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
