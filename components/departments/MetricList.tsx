import { Sparkline } from '@/components/overview/Sparkline';
import { cn } from '@/lib/cn';
import {
  formatMetricValue,
  metricChange,
  type DepartmentMetric,
} from '@/lib/departments';

const TONE = {
  better: 'text-(--color-success)',
  worse: 'text-(--color-critical)',
} as const;

/**
 * "Metrics" on a department view (Figma 236:369): each figure with its
 * change on the previous period and a trend line. Targets can't be set
 * yet, so every row sits under "No target set" rather than being judged
 * against a made-up goal. A figure with nothing to count it from in either
 * period is listed underneath with what it needs, not shown as zero.
 */
export function MetricList({
  metrics,
  days,
  money,
  caveat,
  className,
}: {
  metrics: DepartmentMetric[];
  days: number;
  money: (amount: number) => string;
  caveat: string | null;
  className?: string;
}) {
  const shown = metrics.filter((m) => m.value !== null || m.previous !== null);
  const missing = metrics.filter(
    (m) => m.value === null && m.previous === null,
  );

  return (
    <section
      aria-labelledby="metrics-heading"
      className={cn('flex flex-col gap-(--space-3)', className)}
    >
      <div className="flex flex-wrap items-baseline gap-x-(--space-3) gap-y-(--space-1)">
        <h2
          id="metrics-heading"
          className="text-(--color-text-primary) [font:var(--font-h2)]"
        >
          Metrics
        </h2>
        <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          Change is against the previous {days} days
        </span>
      </div>

      <div>
        <h3 className="pb-(--space-2) text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
          No target set · {shown.length}
        </h3>
        <ul>
          {shown.map((metric) => {
            const change = metricChange(metric, money);
            return (
              <li
                key={metric.key}
                className="grid grid-cols-[1fr_auto] items-center gap-x-(--space-2) gap-y-(--space-0-5) border-t border-(--color-border-subtle) py-(--space-3) md:grid-cols-[1fr_var(--space-28)_var(--space-24)_var(--space-24)]"
              >
                <span className="text-(--color-text-primary) [font:var(--font-body)]">
                  {metric.label}
                </span>
                <span
                  className={cn(
                    'text-right tabular-nums! [font:var(--font-figure-label)]',
                    metric.value === null
                      ? 'text-(--color-text-tertiary)'
                      : 'text-(--color-text-primary)',
                  )}
                >
                  {formatMetricValue(metric, money)}
                </span>
                <span
                  className={cn(
                    'col-start-2 text-right tabular-nums! [font:var(--font-figure-label)] md:col-start-auto',
                    change?.tone
                      ? TONE[change.tone]
                      : 'text-(--color-text-tertiary)',
                  )}
                >
                  {change ? (
                    <>
                      {change.text}
                      {change.tone && (
                        <span className="sr-only">
                          {change.tone === 'better' ? ' (better)' : ' (worse)'}
                        </span>
                      )}
                    </>
                  ) : metric.asOfNow ? (
                    'as of now'
                  ) : (
                    <>
                      —<span className="sr-only">Nothing to compare with</span>
                    </>
                  )}
                </span>
                <span className="hidden justify-end md:flex">
                  {metric.trend && metric.trend.some((n) => n > 0) && (
                    <Sparkline
                      points={metric.trend}
                      width={90}
                      height={18}
                      color={
                        change?.tone === 'worse'
                          ? 'var(--color-critical)'
                          : 'var(--color-text-tertiary)'
                      }
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {missing.length > 0 && (
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          Not shown:{' '}
          {missing
            .map((m) => `${m.label.toLowerCase()} (needs ${m.needs})`)
            .join('; ')}
          .
        </p>
      )}

      {caveat && (
        <p className="flex flex-col gap-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) md:flex-row md:items-center md:gap-(--space-2)">
          <span className="shrink-0 text-(--color-high) [font:var(--font-mono-caption)]">
            Left out
          </span>
          <span className="flex-1 text-(--color-text-secondary) [font:var(--font-caption)]">
            {caveat}
          </span>
        </p>
      )}
    </section>
  );
}
