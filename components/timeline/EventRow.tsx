import { SeverityBadge, type Severity } from '@/components/ui/SeverityBadge';
import { Info } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

const SEVERITIES = new Set([
  'Critical',
  'High',
  'Medium',
  'Low',
  'Informational',
]);

export type EventRowData = {
  id: string;
  /** "06:52", or "Mon 06:52" when it isn't on the day it's listed under. */
  time: string;
  severity: string | null;
  sentence: string;
  /** The imported file it came from, or null if unknown. */
  source: string | null;
};

/** The severity icon, or a quiet info icon when none was recorded. */
export function EventSeverityIcon({
  severity,
  size = 'md',
}: {
  severity: string | null;
  size?: 'sm' | 'md';
}) {
  if (severity && SEVERITIES.has(severity)) {
    return <SeverityBadge severity={severity as Severity} variant="icon" />;
  }
  return (
    <span
      title="No severity recorded"
      className="flex text-(--color-text-tertiary)"
    >
      <Info size={size === 'sm' ? 12 : 16} aria-hidden="true" />
      <span className="sr-only">No severity recorded</span>
    </span>
  );
}

/**
 * One event in the Timeline list (Figma 260:271): time, severity, what
 * happened, and the file it came from. On phones the source drops under
 * the sentence.
 */
export function EventRow({
  event,
  className,
}: {
  event: EventRowData;
  className?: string;
}) {
  return (
    <li
      className={cn(
        'flex items-start gap-(--space-3) border-t border-(--color-border-subtle) py-(--space-2) md:items-center md:gap-(--space-4)',
        className,
      )}
    >
      <span className="w-(--space-10) shrink-0 pt-(--space-0-5) text-(--color-text-tertiary) tabular-nums [font:var(--font-mono-caption)] md:pt-0">
        {event.time}
      </span>
      <span className="shrink-0 pt-(--space-0-5) md:pt-0">
        <EventSeverityIcon severity={event.severity} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-(--space-4)">
        <span className="min-w-0 flex-1 text-(--color-text-primary) [font:var(--font-body)]">
          {event.sentence}
        </span>
        <span className="truncate text-(--color-text-tertiary) [font:var(--font-caption)] md:w-(--space-48) md:shrink-0 md:text-right">
          {event.source ?? 'Source not recorded'}
        </span>
      </span>
    </li>
  );
}
