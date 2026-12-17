import Link from 'next/link';

import { MIN_SCORED_COMPONENTS } from '@/lib/health-score';

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';

/** Shown so the user knows what's coming; none of these can be changed. */
const PLANNED_LEVERS = [
  'Stock-outs',
  'Supplier response time',
  'Overdue invoices',
  'Complaints',
];

/**
 * The Simulator's side column (Figma 95:393): which levers exist, and how
 * the estimate is worked out — in words that match lib/health-score.ts.
 */
export function SimulatorRail({
  formulaVersion,
  hasDeliveries,
}: {
  formulaVersion: number;
  /** False when there are no deliveries to change, so the lever is idle. */
  hasDeliveries: boolean;
}) {
  return (
    <aside className="flex flex-col gap-(--space-7)">
      <section aria-labelledby="sim-levers" className="flex flex-col">
        <h2 id="sim-levers" className={KICKER}>
          What you can change
        </h2>
        <ul className="mt-(--space-2) flex flex-col">
          <li className="flex min-h-(--space-11) items-center gap-(--space-2) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3)">
            <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
              Delayed deliveries
            </span>
            <span className="flex-1" />
            {hasDeliveries ? (
              <span className="text-(--color-brand-accent) [font:var(--font-caption)]">
                Changing
              </span>
            ) : (
              <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                Needs deliveries
              </span>
            )}
          </li>
          {PLANNED_LEVERS.map((lever) => (
            <li
              key={lever}
              className="flex min-h-(--space-10) items-center gap-(--space-2) px-(--space-3)"
            >
              <span className="text-(--color-text-tertiary) [font:var(--font-body)]">
                {lever}
              </span>
              <span className="flex-1" />
              <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                Not modelled yet
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-(--space-1) text-(--color-text-tertiary) [font:var(--font-caption)]">
          Only one lever is built so far. The others are planned, so they’re
          shown but can’t be changed.
        </p>
      </section>

      <section
        aria-labelledby="sim-method"
        className="flex flex-col gap-(--space-2)"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-(--space-2)">
          <h2 id="sim-method" className={KICKER}>
            How it’s worked out
          </h2>
          <Link
            href="/overview#health-title"
            className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            About the Health Score
          </Link>
        </div>
        <ul className="flex flex-col gap-(--space-2) text-(--color-text-secondary) [font:var(--font-body)]">
          <li>
            · Each part scores 0–100. Delivery = the share of deliveries not
            delayed.
          </li>
          <li>
            · Health is the average of the parts that have data, each worth the
            same. It needs at least {MIN_SCORED_COMPONENTS} parts with data.
          </li>
          <li>
            · The simulator reruns that same formula with your change. Nothing
            is predicted.
          </li>
        </ul>
        <p className="text-(--color-text-tertiary) [font:var(--font-mono-caption)]">
          Health formula v{formulaVersion}
        </p>
      </section>
    </aside>
  );
}
