import Link from 'next/link';

import { EventSeverityIcon } from '@/components/timeline/EventRow';
import { cn } from '@/lib/cn';
import type { RecentEvent, SidePanel } from '@/lib/department-data';

const HEADING =
  'shrink-0 text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

/** A short ranked list beside the metrics (Figma 240:382). */
export function SideList({
  panel,
  className,
}: {
  panel: SidePanel;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="side-list-heading"
      className={cn('flex flex-col gap-(--space-3)', className)}
    >
      <h2 id="side-list-heading" className={HEADING}>
        {panel.title}
      </h2>
      {panel.rows.length === 0 ? (
        <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
          {panel.empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-(--space-3)">
          {panel.rows.map((row) => (
            <li key={row.key} className="flex items-baseline gap-(--space-2)">
              <span className="min-w-0 truncate text-(--color-text-primary) [font:var(--font-body)]">
                {row.label}
              </span>
              <span className="ml-auto shrink-0 text-(--color-text-tertiary) [font:var(--font-caption)]">
                {row.detail}
              </span>
              <span
                className={cn(
                  'shrink-0 tabular-nums! [font:var(--font-figure-label)]',
                  row.flagged
                    ? 'text-(--color-high)'
                    : 'text-(--color-text-primary)',
                )}
              >
                {row.value}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        {panel.caption}
      </p>
    </section>
  );
}

/** The latest events for a department, linking on to Timeline (240:403). */
export function RecentEvents({
  department,
  events,
  timelineHref,
  formatTime,
  className,
}: {
  department: string;
  events: RecentEvent[];
  timelineHref: string;
  formatTime: (date: Date) => string;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="recent-events-heading"
      className={cn('flex flex-col', className)}
    >
      <div className="flex items-center gap-(--space-2) pb-(--space-2)">
        <h2 id="recent-events-heading" className={HEADING}>
          Recent in {department}
        </h2>
        <Link
          href={timelineHref}
          className="ml-auto rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
        >
          Timeline
        </Link>
      </div>
      {events.length === 0 ? (
        <p className="border-t border-(--color-border-subtle) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          No {department.toLowerCase()} events recorded yet.
        </p>
      ) : (
        <ul>
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-start gap-(--space-3) border-t border-(--color-border-subtle) py-(--space-2)"
            >
              <span className="w-(--space-20) shrink-0 text-(--color-text-tertiary) tabular-nums [font:var(--font-mono-caption)]">
                {formatTime(event.timestamp)}
              </span>
              <span className="shrink-0 pt-(--space-0-5)">
                <EventSeverityIcon severity={event.severity} size="sm" />
              </span>
              <span className="min-w-0 flex-1 text-(--color-text-secondary) [font:var(--font-caption)]">
                {event.sentence}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
