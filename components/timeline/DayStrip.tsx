import { cn } from '@/lib/cn';
import type { SeverityMix } from '@/lib/timeline';

export type DayStripDay = {
  key: string;
  /** "Wed 18" */
  label: string;
  mix: SeverityMix;
  isToday: boolean;
};

const SEGMENTS = [
  { key: 'critical', label: 'Critical', fill: 'bg-(--color-critical)' },
  { key: 'high', label: 'High', fill: 'bg-(--color-high)' },
  {
    key: 'other',
    label: 'Medium or lower',
    fill: 'bg-(--color-border-strong)',
  },
] as const;

function describe(day: DayStripDay): string {
  const { critical, high, total } = day.mix;
  const parts = [`${total} ${total === 1 ? 'event' : 'events'}`];
  if (critical) parts.push(`${critical} critical`);
  if (high) parts.push(`${high} high`);
  return `${day.label}: ${parts.join(', ')}`;
}

/**
 * "Events per day" (Figma 222:424): one card per day with the count and a
 * bar split by severity. A day with events links down to its list. Scrolls
 * sideways on narrow screens rather than squeezing the counts.
 */
export function DayStrip({
  days,
  className,
}: {
  days: DayStripDay[];
  className?: string;
}) {
  return (
    <section
      aria-labelledby="day-strip-heading"
      className={cn('flex flex-col gap-(--space-3)', className)}
    >
      <div className="flex flex-wrap items-center gap-x-(--space-4) gap-y-(--space-1)">
        <h2
          id="day-strip-heading"
          className="text-(--color-text-primary) [font:var(--font-label-md)]"
        >
          Events per day
        </h2>
        <ul
          aria-label="Bar colours"
          className="ml-auto flex flex-wrap gap-(--space-4)"
        >
          {SEGMENTS.map((segment) => (
            <li
              key={segment.key}
              className="flex items-center gap-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-(--space-2) rounded-(--radius-xs)',
                  segment.fill,
                )}
              />
              {segment.label}
            </li>
          ))}
        </ul>
      </div>
      <ol className="flex [scrollbar-width:none] gap-(--space-2) overflow-x-auto">
        {days.map((day) => {
          const body = (
            <>
              <span
                className={cn(
                  '[font:var(--font-caption)]',
                  day.isToday
                    ? 'text-(--color-text-primary)'
                    : 'text-(--color-text-tertiary)',
                )}
              >
                {day.label}
              </span>
              <span className="text-(--color-text-primary) tabular-nums [font:var(--font-h2)]">
                {day.mix.total}
              </span>
              <span aria-hidden="true" className="flex h-1 w-full gap-0.5">
                {day.mix.total === 0 ? (
                  <span className="flex-1 rounded-(--radius-xs) bg-(--color-border-subtle)" />
                ) : (
                  SEGMENTS.filter((s) => day.mix[s.key] > 0).map((segment) => (
                    <span
                      key={segment.key}
                      className={cn('rounded-(--radius-xs)', segment.fill)}
                      style={{ flexGrow: day.mix[segment.key] }}
                    />
                  ))
                )}
              </span>
            </>
          );
          const card = cn(
            'flex min-w-(--space-24) flex-1 flex-col gap-(--space-2) rounded-(--radius-lg) border px-(--space-4) py-(--space-3)',
            day.isToday
              ? 'border-(--color-border-selected) bg-(--color-brand-tint-subtle)'
              : 'border-(--color-border-subtle)',
          );
          return (
            <li key={day.key} className="flex flex-1">
              {day.mix.total > 0 ? (
                <a
                  href={`#day-${day.key}`}
                  aria-label={describe(day)}
                  className={cn(
                    card,
                    'hover:border-(--color-border-strong) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
                  )}
                >
                  {body}
                </a>
              ) : (
                <div aria-label={describe(day)} role="group" className={card}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
