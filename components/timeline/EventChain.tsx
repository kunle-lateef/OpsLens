import { Fragment } from 'react';

import {
  EventSeverityIcon,
  type EventRowData,
} from '@/components/timeline/EventRow';
import { cn } from '@/lib/cn';

// A group is built on a real, shared foreign key (OperationalEvent.
// groupKey — see db-migration-runner/SKILL.md's note on that field), never
// on time proximity. The footnote states that shared fact plainly — unlike
// CausalChain, this isn't an AI inference, it's a recorded link, so it
// doesn't need "likely" framing. It doesn't claim one event caused the
// next either: the arrows only show order in time.

/**
 * A "Related group" card on Timeline (Figma 260:238): the events about one
 * order or customer, oldest first, left to right (top to bottom on phones).
 */
export function EventChain({
  subject,
  events,
  className,
}: {
  /** What the events share: "order #48213", "Brightmart". */
  subject: string;
  events: EventRowData[];
  className?: string;
}) {
  return (
    <li
      className={cn(
        'flex flex-col gap-(--space-3) rounded-(--radius-xl) border border-(--color-border-subtle) px-(--space-4) py-(--space-4) md:px-(--space-5)',
        className,
      )}
    >
      <h3 className="text-(--color-text-primary) [font:var(--font-h3)]">
        {events.length} events on {subject}
      </h3>
      <ol className="flex flex-col gap-(--space-2) md:flex-row md:items-stretch md:overflow-x-auto">
        {events.map((event, index) => (
          <Fragment key={event.id}>
            {index > 0 && (
              <li
                aria-hidden="true"
                className="self-center text-(--color-text-tertiary) [font:var(--font-mono-caption)]"
              >
                <span className="md:hidden">↓</span>
                <span className="hidden md:inline">→</span>
              </li>
            )}
            <li className="flex min-w-0 flex-col gap-(--space-1) rounded-(--radius-md) border border-(--color-border-subtle) p-(--space-3) md:min-w-(--space-56) md:flex-1">
              <span className="flex items-center gap-(--space-2) text-(--color-text-tertiary) tabular-nums [font:var(--font-mono-caption)]">
                <EventSeverityIcon severity={event.severity} size="sm" />
                {event.time}
              </span>
              <span className="text-(--color-text-primary) [font:var(--font-caption)]">
                {event.sentence}
              </span>
              <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                {event.source ?? 'Source not recorded'}
              </span>
            </li>
          </Fragment>
        ))}
      </ol>
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        Grouped because {events.length === 2 ? 'both are' : 'all are'} about{' '}
        {subject}.
      </p>
    </li>
  );
}
