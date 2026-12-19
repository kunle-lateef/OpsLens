import Link from 'next/link';

import { buttonVariants } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChip } from '@/components/ui/FilterChip';
import { LinkMenu } from '@/components/ui/LinkMenu';
import { Clock, SearchX } from '@/components/ui/icons';
import { DayStrip } from '@/components/timeline/DayStrip';
import { EventChain } from '@/components/timeline/EventChain';
import { EventRow, type EventRowData } from '@/components/timeline/EventRow';
import { GroupToggle } from '@/components/timeline/GroupToggle';
import { getSession } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { db } from '@/lib/db';
import { DEPARTMENTS } from '@/lib/issues-feed';
import { resolveEventLabels } from '@/lib/timeline-labels';
import {
  PERIOD_DAYS,
  PERIOD_LABEL,
  SEVERITY_FLOORS,
  SEVERITY_FLOOR_LABEL,
  TIMELINE_PERIODS,
  buildTimelineDays,
  dayHeading,
  dayKey,
  eventSentence,
  inDepartment,
  meetsSeverity,
  parseTimelineQuery,
  dayKeysEndingAt,
  recentDayKeys,
  severityMix,
  shortDayLabel,
  timelineHref,
  type TimelineDepartment,
  type TimelineEvent,
} from '@/lib/timeline';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Midday UTC on a calendar day — a safe anchor for widening a window. */
function dayStart(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}
// Enough for a busy month; past this the page says it's showing the latest.
const EVENT_LIMIT = 1000;
// Items shown per day before "Show N more".
const DAY_PREVIEW = 12;

// Timeline (Figma "Timeline — Desktop", 71:1265): every operational event
// in the chosen period, newest day first, with a per-day count strip.
// Filters live in the URL. Events about the same order or customer are
// grouped on a real shared key recorded at import, never guessed from
// timing, and grouping can be turned off to see every event on its own.
export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  const { organizationId } = session!.user;
  const query = parseTimelineQuery(await searchParams);

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { timezone: true },
  });
  const timeZone = organization?.timezone ?? 'UTC';
  const now = new Date();
  const days = PERIOD_DAYS[query.period];
  const todayKey = dayKey(now, timeZone);
  // An end day in the past shows that period instead of the latest one.
  const endKey = query.end && query.end < todayKey ? query.end : null;
  const keys = endKey
    ? dayKeysEndingAt(endKey, days)
    : recentDayKeys(now, timeZone, days);
  const keySet = new Set(keys);

  // A day and a half of slack either side of the window; the exact calendar
  // days are then picked in the organization's time zone.
  const windowStart = new Date(dayStart(keys[0]).getTime() - 1.5 * DAY_MS);
  const windowEnd = new Date(
    dayStart(keys[keys.length - 1]).getTime() + 1.5 * DAY_MS,
  );
  const raw = await db.operationalEvent.findMany({
    where: {
      organizationId,
      timestamp: { gte: windowStart, lt: windowEnd },
    },
    orderBy: { timestamp: 'desc' },
    take: EVENT_LIMIT + 1,
  });
  const truncated = raw.length > EVENT_LIMIT;
  const inWindow = raw
    .slice(0, EVENT_LIMIT)
    .filter((event) => keySet.has(dayKey(event.timestamp, timeZone)));
  const filtered = inWindow.filter(
    (event) =>
      inDepartment(event.type, query.department) &&
      meetsSeverity(event.severity, query.severity),
  );

  const endDate = endKey ? dayHeading(endKey, todayKey).date : null;
  const periodPhrase = endDate
    ? query.period === 'today'
      ? `on ${endDate}`
      : `in the ${days} days up to ${endDate}`
    : query.period === 'today'
      ? 'today'
      : `in the last ${days} days`;

  // With nothing in the window and no filters, point to the latest earlier
  // day that has events, so old data is one click away rather than hidden.
  const hasFilters = query.department !== null || query.severity !== 'all';
  const latestEarlier =
    filtered.length === 0 && !hasFilters
      ? await db.operationalEvent.findFirst({
          where: { organizationId, timestamp: { lt: windowStart } },
          orderBy: { timestamp: 'desc' },
          select: { timestamp: true },
        })
      : null;
  const latestEarlierKey = latestEarlier
    ? dayKey(latestEarlier.timestamp, timeZone)
    : null;

  const groupKeys = [
    ...new Set(filtered.flatMap((e) => (e.groupKey ? [e.groupKey] : []))),
  ];
  const idsFor = (prefix: string) =>
    groupKeys
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));
  const sourceIds = [
    ...new Set(filtered.flatMap((e) => (e.sourceId ? [e.sourceId] : []))),
  ];

  const [labels, imports, orders, customers] = await Promise.all([
    resolveEventLabels(filtered),
    sourceIds.length
      ? db.dataImport.findMany({
          where: { organizationId, id: { in: sourceIds } },
          select: { id: true, fileName: true },
        })
      : [],
    idsFor('order:').length
      ? db.order.findMany({
          where: { organizationId, id: { in: idsFor('order:') } },
          select: { id: true, externalId: true },
        })
      : [],
    idsFor('customer:').length
      ? db.customer.findMany({
          where: { organizationId, id: { in: idsFor('customer:') } },
          select: { id: true, name: true },
        })
      : [],
  ]);
  const fileName = new Map(imports.map((i) => [i.id, i.fileName]));
  const subjectFor = new Map<string, string>([
    ...orders.map(
      (o) =>
        [
          `order:${o.id}`,
          `order #${o.externalId ?? o.id.slice(0, 8)}`,
        ] as const,
    ),
    ...customers.map((c) => [`customer:${c.id}`, c.name] as const),
  ]);

  const events: TimelineEvent[] = filtered.map((event) => ({
    id: event.id,
    type: event.type,
    entityType: event.entityType,
    timestamp: event.timestamp,
    severity: event.severity,
    groupKey: event.groupKey,
    label: labels.get(event.id) ?? null,
    source: event.sourceId ? (fileName.get(event.sourceId) ?? null) : null,
  }));
  const timelineDays = buildTimelineDays(events, timeZone, query.grouped);

  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  });
  const weekday = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
  });
  const toRow = (event: TimelineEvent, listedOn: string): EventRowData => ({
    id: event.id,
    time:
      dayKey(event.timestamp, timeZone) === listedOn
        ? clock.format(event.timestamp)
        : `${weekday.format(event.timestamp)} ${clock.format(event.timestamp)}`,
    severity: event.severity,
    sentence: eventSentence(event),
    source: event.source,
  });

  const eventsByDay = new Map(timelineDays.map((d) => [d.key, d.events]));
  const stripDays = keys.map((key) => ({
    key,
    label: shortDayLabel(key),
    mix: severityMix(eventsByDay.get(key) ?? []),
    isToday: key === todayKey,
  }));

  const segment =
    'flex h-(--space-7) items-center rounded-(--radius-sm) px-(--space-3) whitespace-nowrap [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

  return (
    <div className="flex flex-col gap-(--space-6)">
      <h1 className="text-(--color-text-primary) [font:var(--font-h1)] md:sr-only">
        Timeline
      </h1>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-(--space-2)">
        <nav
          aria-label="Period"
          className="flex shrink-0 gap-0.5 rounded-(--radius-md) border border-(--color-border-control) p-(--space-1)"
        >
          {TIMELINE_PERIODS.map((period) => (
            <Link
              key={period}
              href={timelineHref(query, { period })}
              scroll={false}
              aria-current={query.period === period ? 'true' : undefined}
              className={cn(
                segment,
                query.period === period
                  ? 'bg-(--color-surface-elevated) text-(--color-text-primary)'
                  : 'text-(--color-text-secondary) hover:text-(--color-text-primary)',
              )}
            >
              {PERIOD_LABEL[period]}
            </Link>
          ))}
        </nav>
        <span
          aria-hidden="true"
          className="mx-(--space-1) hidden h-(--space-5) w-px bg-(--color-border-subtle) md:block"
        />
        <nav
          aria-label="Department"
          className="flex [scrollbar-width:none] gap-(--space-2) overflow-x-auto"
        >
          <FilterChip
            href={timelineHref(query, { department: null })}
            active={query.department === null}
            activeText="showing all"
          >
            All
          </FilterChip>
          {DEPARTMENTS.map((department) => {
            const key = department.toLowerCase() as TimelineDepartment;
            return (
              <FilterChip
                key={key}
                href={timelineHref(query, {
                  department: query.department === key ? null : key,
                })}
                active={query.department === key}
              >
                {department}
              </FilterChip>
            );
          })}
        </nav>
        <div className="flex w-full items-center gap-(--space-4) md:ml-auto md:w-auto">
          <LinkMenu
            current={query.severity}
            menuLabel="Severity"
            options={SEVERITY_FLOORS.map((floor) => ({
              key: floor,
              label: SEVERITY_FLOOR_LABEL[floor],
              href: timelineHref(query, { severity: floor }),
            }))}
          />
          <GroupToggle
            checked={query.grouped}
            href={timelineHref(query, { grouped: !query.grouped })}
            className="ml-auto md:ml-0"
          />
        </div>
      </div>

      {endKey && (
        <p className="flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          Showing {periodPhrase}, not the latest days.
          <Link
            href={timelineHref(query, { end: null })}
            scroll={false}
            className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            Back to today
          </Link>
        </p>
      )}

      {query.period !== 'today' && events.length > 0 && (
        <DayStrip days={stripDays} />
      )}

      {events.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No events match these filters"
            description={`Nothing recorded ${periodPhrase} fits this department and severity.`}
            action={
              <Link
                href={timelineHref(query, {
                  department: null,
                  severity: 'all',
                })}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                Clear filters
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={Clock}
            title={
              !endKey && query.period === 'today'
                ? 'Nothing recorded today yet'
                : `Nothing recorded ${periodPhrase}`
            }
            description={
              latestEarlierKey
                ? `The most recent event before this was on ${dayHeading(latestEarlierKey, todayKey).date}. Import newer data to see recent days here.`
                : 'Events appear here as soon as you import orders, deliveries, invoices, inventory or complaints.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-(--space-2)">
                {latestEarlierKey && (
                  <Link
                    href={timelineHref(query, { end: latestEarlierKey })}
                    scroll={false}
                    className={buttonVariants({
                      variant: 'primary',
                      size: 'sm',
                    })}
                  >
                    {query.period === 'today'
                      ? `Show ${dayHeading(latestEarlierKey, todayKey).date}`
                      : `Show ${days} days up to ${dayHeading(latestEarlierKey, todayKey).date}`}
                  </Link>
                )}
                <Link
                  href="/data"
                  className={buttonVariants({
                    variant: 'secondary',
                    size: 'sm',
                  })}
                >
                  Import data
                </Link>
              </div>
            }
          />
        )
      ) : (
        <div className="flex flex-col gap-(--space-8)">
          {timelineDays.map((day) => {
            const heading = dayHeading(day.key, todayKey);
            const count = day.events.length;
            const shown = day.items.slice(0, DAY_PREVIEW);
            const hidden = day.items.slice(DAY_PREVIEW);
            const renderItem = (item: (typeof day.items)[number]) =>
              item.kind === 'event' ? (
                <EventRow
                  key={item.event.id}
                  event={toRow(item.event, day.key)}
                />
              ) : (
                <EventChain
                  key={item.key}
                  subject={subjectFor.get(item.key) ?? 'the same record'}
                  events={item.events.map((e) => toRow(e, day.key))}
                  className="mb-(--space-4)"
                />
              );
            return (
              <section
                key={day.key}
                id={`day-${day.key}`}
                aria-labelledby={`day-${day.key}-heading`}
                className="flex scroll-mt-(--space-20) flex-col gap-(--space-4)"
              >
                <div className="flex flex-wrap items-baseline gap-x-(--space-3)">
                  <h2
                    id={`day-${day.key}-heading`}
                    className="text-(--color-text-primary) [font:var(--font-h2)]"
                  >
                    {heading.title}
                  </h2>
                  <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                    {heading.title === heading.date ? '' : `${heading.date} · `}
                    {count} {count === 1 ? 'event' : 'events'}
                  </span>
                </div>
                <ul className="flex flex-col">{shown.map(renderItem)}</ul>
                {hidden.length > 0 && (
                  <details className="group">
                    <summary className="w-fit cursor-pointer list-none rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] group-open:hidden hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none">
                      Show {hidden.length} more from{' '}
                      {heading.title === 'Today' ||
                      heading.title === 'Yesterday'
                        ? heading.title.toLowerCase()
                        : heading.date}
                    </summary>
                    <ul className="flex flex-col">{hidden.map(renderItem)}</ul>
                  </details>
                )}
              </section>
            );
          })}
          {truncated && (
            <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              Showing the latest {EVENT_LIMIT.toLocaleString('en-GB')} events.
              Pick a shorter period or a department to see the rest.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
