import Link from 'next/link';

import { Sparkline } from '@/components/overview/Sparkline';
import {
  describeHealthChange,
  formatHealthChange,
  type HealthPoint,
} from '@/lib/brief-format';
import { cn } from '@/lib/cn';
import {
  HEALTH_COMPONENT_METHOD,
  HEALTH_SCORE_ALGORITHM_VERSION,
  MIN_SCORED_COMPONENTS,
  type HealthComponentKey,
  type HealthScoreResult,
} from '@/lib/health-score';

const COMPONENT_LABEL: Record<HealthComponentKey, string> = {
  delivery: 'Delivery',
  inventory: 'Inventory',
  customer: 'Customer',
  financial: 'Financial',
  incident: 'Incident',
};

type HealthPanelProps = {
  healthScore: HealthScoreResult;
  history: HealthPoint[];
  now: Date;
  timeZone: string;
  className?: string;
};

function changeColor(delta: number) {
  if (delta < 0) return 'var(--color-critical)';
  if (delta > 0) return 'var(--color-success)';
  return 'var(--color-text-tertiary)';
}

/**
 * The Operational Health Score in the Brief's margin (Figma "Health · why
 * it moved"): the score, its change, the 14-day line, the five parts and
 * how each is calculated — never the number alone. A part without data says
 * so instead of being averaged around silently.
 *
 * The design's per-part change column ("Delivery 68, −6") is left out: only
 * the overall score is snapshotted daily, so a per-part change would have
 * to be invented.
 */
export function HealthPanel({
  healthScore,
  history,
  now,
  timeZone,
  className,
}: HealthPanelProps) {
  const change =
    healthScore.overall === null
      ? null
      : describeHealthChange(history, now, timeZone);
  const trend = history.map((point) => point.overall);
  const componentKeys = Object.keys(
    healthScore.components,
  ) as HealthComponentKey[];
  const scoredCount = componentKeys.filter(
    (key) => healthScore.components[key].score !== null,
  ).length;

  return (
    <section
      aria-labelledby="health-title"
      className={cn('flex flex-col gap-(--space-3)', className)}
    >
      <h2
        id="health-title"
        className="text-(--color-text-tertiary) [font:var(--font-label)]"
      >
        Operational health
      </h2>

      <div className="flex flex-wrap items-baseline gap-x-(--space-2-5)">
        <span className="text-(--color-text-primary) tabular-nums [font:var(--font-display)]">
          {healthScore.overall ?? '—'}
          {healthScore.overall !== null && (
            <span className="sr-only"> out of 100</span>
          )}
        </span>
        {healthScore.overall === null ? (
          <span className="text-(--color-text-secondary) [font:var(--font-label-md)]">
            Not enough data yet
          </span>
        ) : (
          change && (
            <span
              className="[font:var(--font-label-md)]"
              style={{ color: changeColor(change.delta) }}
            >
              {formatHealthChange(change)}
            </span>
          )
        )}
      </div>

      {healthScore.overall === null && (
        <div className="flex flex-col gap-(--space-1) text-(--color-text-secondary) [font:var(--font-caption)]">
          <p>
            {scoredCount} of {componentKeys.length} areas have data. The score
            shows once {MIN_SCORED_COMPONENTS} do. Each area still shows its own
            number below.
          </p>
          <Link
            href="/data"
            className="self-start text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            Upload data →
          </Link>
        </div>
      )}

      {/* A partial score has no line: earlier points may come from a
          different mix of areas, so they wouldn't compare. */}
      {healthScore.overall !== null && trend.length >= 2 && (
        <Sparkline
          points={trend}
          width={320}
          height={52}
          color={changeColor(trend[trend.length - 1] - trend[0])}
          className="hidden max-w-full sm:block"
        />
      )}

      <dl className="flex flex-col pt-(--space-1)">
        {componentKeys.map((key) => {
          const { score } = healthScore.components[key];
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-(--space-2) border-t border-(--color-border-subtle) py-(--space-2)"
            >
              <dt className="text-(--color-text-secondary) [font:var(--font-body)]">
                {COMPONENT_LABEL[key]}
              </dt>
              <dd
                className={cn(
                  'tabular-nums',
                  score === null
                    ? 'text-(--color-text-tertiary) [font:var(--font-caption)]'
                    : 'text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]',
                )}
              >
                {score ?? 'No data'}
              </dd>
            </div>
          );
        })}
      </dl>

      <details className="group">
        <summary className="cursor-pointer list-none text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          How the score works{' '}
          <span
            aria-hidden="true"
            className="inline-block group-open:rotate-90"
          >
            →
          </span>
        </summary>
        <div className="flex flex-col gap-(--space-2) pt-(--space-3) text-(--color-text-secondary) [font:var(--font-caption)]">
          <p>
            Each part covers the last 30 days. The score is the average of the
            parts that have data, each weighted equally. There&rsquo;s no score
            until at least {MIN_SCORED_COMPONENTS} parts have data (formula
            version {HEALTH_SCORE_ALGORITHM_VERSION}).
          </p>
          <dl className="flex flex-col gap-(--space-1)">
            {(Object.keys(HEALTH_COMPONENT_METHOD) as HealthComponentKey[]).map(
              (key) => (
                <div key={key}>
                  <dt className="inline text-(--color-text-primary)">
                    {COMPONENT_LABEL[key]}:{' '}
                  </dt>
                  <dd className="inline">{HEALTH_COMPONENT_METHOD[key]}</dd>
                </div>
              ),
            )}
          </dl>
        </div>
      </details>
    </section>
  );
}
