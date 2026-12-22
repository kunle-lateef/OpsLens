import Link from 'next/link';

import { AuditFiltersBar } from '@/components/settings/AuditFiltersBar';
import { SettingsHeader } from '@/components/settings/SettingsHeader';
import { Button, buttonVariants } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Download, ScrollText } from '@/components/ui/icons';
import {
  AUDIT_CATEGORIES,
  auditFiltersQuery,
  dayKey,
  latestAuditEntryAt,
  latestEntryText,
  loadAuditLog,
  parseAuditFilters,
  type AuditRow,
} from '@/lib/audit-log';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';

// Audit log (Figma 310:2386): every human decision and change, newest first,
// grouped by day in the workspace's time zone. System entries (no userId)
// are left out — this is the record of what people decided.
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  const { organizationId } = session!.user;
  const filters = parseAuditFilters(await searchParams);
  const now = new Date();

  const [organization, people, { rows, truncated }] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    }),
    db.user.findMany({
      where: { organizationId },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
    loadAuditLog(organizationId, filters, now),
  ]);
  const timeZone = organization.timezone;

  // A period that hides everything says when the latest matching entry was
  // and offers all time (UX audit p3).
  const latestAt =
    rows.length === 0 && filters.days
      ? await latestAuditEntryAt(organizationId, filters)
      : null;
  const person = people.find((p) => p.id === filters.person);
  const personLabel = person ? (person.name ?? person.email) : null;
  const allTimeHref = `/settings/audit-log?${auditFiltersQuery({ ...filters, days: null })}`;

  const groups = new Map<string, AuditRow[]>();
  for (const row of rows) {
    const key = dayKey(row.at, timeZone);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const today = dayKey(now, timeZone);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000), timeZone);
  const dayLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
  const timeLabel = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

  return (
    <>
      <SettingsHeader
        title="Audit log"
        subtitle="Every human decision and status change in this workspace, with who made it and when."
      >
        {rows.length === 0 ? (
          // Nothing to download, so the button says so instead of
          // downloading an empty file (UX audit p3).
          <Button
            variant="secondary"
            size="sm"
            disabled
            title="Nothing to export"
            aria-describedby="audit-export-empty"
            className="gap-(--space-1-5)"
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
            <span id="audit-export-empty" className="sr-only">
              Nothing to export
            </span>
          </Button>
        ) : (
          <Link
            href={`/settings/audit-log/export.csv?${auditFiltersQuery(filters)}`}
            prefetch={false}
            className={buttonVariants({
              variant: 'secondary',
              size: 'sm',
              className: 'gap-(--space-1-5)',
            })}
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </Link>
        )}
      </SettingsHeader>

      <AuditFiltersBar
        filters={filters}
        people={people.map((p) => ({ id: p.id, label: p.name ?? p.email }))}
        categories={Object.entries(AUDIT_CATEGORIES).map(([value, c]) => ({
          value,
          label: c.label,
        }))}
      />

      {rows.length === 0 && latestAt ? (
        <EmptyState
          icon={ScrollText}
          title={`Nothing in the last ${filters.days} days`}
          description={latestEntryText(
            filters,
            personLabel,
            latestAt,
            timeZone,
          )}
          action={
            <Link href={allTimeHref} className={buttonVariants({ size: 'sm' })}>
              Show all time
            </Link>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="Nothing recorded for these filters"
          description="Try a different person or action."
        />
      ) : (
        <div className="flex flex-col gap-(--space-6)">
          {[...groups.entries()].map(([key, dayRows]) => (
            <section
              key={key}
              aria-label={dayLabel.format(dayRows[0].at)}
              className="flex flex-col gap-(--space-2)"
            >
              <h2 className="text-(--color-text-tertiary) [font:var(--font-mono-caption)]">
                {key === today
                  ? 'Today'
                  : key === yesterday
                    ? 'Yesterday'
                    : dayLabel.format(dayRows[0].at)}
              </h2>
              <ul className="flex flex-col rounded-(--radius-lg) border border-(--color-border-subtle)">
                {dayRows.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-col gap-(--space-1) border-b border-(--color-border-subtle) px-(--space-4) py-(--space-3) last:border-b-0 sm:flex-row sm:items-baseline sm:gap-(--space-4)"
                  >
                    <time
                      dateTime={row.at.toISOString()}
                      className="shrink-0 text-(--color-text-tertiary) [font:var(--font-mono-label)] sm:w-12"
                    >
                      {timeLabel.format(row.at)}
                    </time>
                    <p className="min-w-0 flex-1 text-(--color-text-secondary) [font:var(--font-body)]">
                      <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
                        {row.person}
                      </span>{' '}
                      {row.description}
                    </p>
                    {row.issue && (
                      <Link
                        href={`/issues/${row.issue.id}`}
                        className="min-w-0 truncate text-(--color-brand-accent) [font:var(--font-label)] hover:underline sm:max-w-56"
                      >
                        {row.issue.title}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {truncated && (
            <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              Showing the latest 1,000 entries. Narrow the filters to see older
              ones.
            </p>
          )}
        </div>
      )}
    </>
  );
}
