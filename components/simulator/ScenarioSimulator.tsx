'use client';

import { useMemo, useState } from 'react';

import type { HealthScoreInputs } from '@/lib/health-score';
import { cn } from '@/lib/cn';
import {
  ceilingNote,
  clampCut,
  CUT_STEP,
  DEFAULT_CUT,
  delayedShare,
  fewerText,
  outcomeRows,
} from '@/lib/simulator';

const KICKER =
  'text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';
const PANEL =
  'flex flex-col rounded-(--radius-lg) border border-(--color-border-subtle) px-(--space-5) py-(--space-4)';
const NUM =
  'w-(--space-16) shrink-0 pl-(--space-3) text-right tabular-nums md:w-(--space-24)';
const TICKS = [0, 25, 50, 75, 100];

/**
 * The Scenario Simulator's main column (Figma 95:393): what was observed,
 * the one assumption the user changes, and the estimated outcome — the
 * health formula run again on the changed input, shown for several cuts so
 * the user sees the shape, not just one number. Foundation only: one
 * lever (AGENTS.md's Should-Have scope).
 */
export function ScenarioSimulator({
  inputs,
  observedHealth,
  formulaVersion,
  periodLabel = 'last 30 days',
}: {
  inputs: HealthScoreInputs;
  observedHealth: number | null;
  formulaVersion: number;
  /** Which 30 days were counted: "last 30 days" or "30 days to Sun 13 Sept". */
  periodLabel?: string;
}) {
  const [cut, setCut] = useState(DEFAULT_CUT);
  const { totalDeliveries, delayedDeliveries } = inputs.delivery;

  const rows = useMemo(() => outcomeRows(inputs, cut), [inputs, cut]);
  const note = useMemo(() => ceilingNote(inputs), [inputs]);

  return (
    <div className="flex flex-col gap-(--space-7)">
      <header className="flex flex-col gap-(--space-2)">
        <p className={KICKER}>Estimate · not a forecast</p>
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          What if fewer deliveries were late?
        </h1>
      </header>

      <section
        aria-labelledby="sim-observed"
        className={cn(PANEL, 'gap-(--space-2)')}
      >
        <h2 id="sim-observed" className={KICKER}>
          Observed · {periodLabel}
        </h2>
        <p className="flex flex-wrap items-baseline gap-x-(--space-2)">
          <span className="text-(--color-text-primary) tabular-nums [font:var(--font-h2)]">
            {delayedDeliveries.toLocaleString('en-GB')} of{' '}
            {totalDeliveries.toLocaleString('en-GB')}
          </span>
          <span className="text-(--color-text-secondary) [font:var(--font-body)]">
            deliveries were delayed ({delayedShare(inputs)}%)
            {observedHealth !== null && ` · health ${observedHealth}`}
          </span>
        </p>
      </section>

      <section
        aria-labelledby="sim-assumption"
        className={cn(PANEL, 'gap-(--space-3)')}
      >
        <div className="flex items-center gap-(--space-2)">
          <h2 id="sim-assumption" className={KICKER}>
            Assumption · the one thing you change
          </h2>
          <span className="flex-1" />
          <span
            aria-hidden="true"
            className="text-(--color-text-primary) tabular-nums [font:var(--font-h2)]"
          >
            {cut === 0 ? '0%' : `−${cut}%`}
          </span>
        </div>
        <label
          htmlFor="sim-cut"
          className="text-(--color-text-primary) [font:var(--font-body)]"
        >
          If delayed deliveries fell by {cut}% —{' '}
          {fewerText(delayedDeliveries, cut)} — with volume and everything else
          unchanged.
        </label>
        <div className="flex flex-col gap-(--space-2)">
          <input
            id="sim-cut"
            type="range"
            min={0}
            max={100}
            step={CUT_STEP}
            value={cut}
            aria-valuetext={`Cut delays by ${cut}%`}
            onChange={(event) => setCut(clampCut(Number(event.target.value)))}
            className="range-slider w-full focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--color-surface-base)"
            style={{
              background: `linear-gradient(to right, var(--color-brand-solid) ${cut}%, var(--color-border-subtle) ${cut}%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="flex tabular-nums! [font:var(--font-figure-caption)]"
          >
            {TICKS.map((tick, index) => (
              <span
                key={tick}
                className={cn(
                  'flex-1',
                  index === 0
                    ? 'text-left'
                    : index === TICKS.length - 1
                      ? 'text-right'
                      : 'text-center',
                  tick === cut
                    ? 'text-(--color-text-primary)'
                    : 'text-(--color-text-tertiary)',
                )}
              >
                {tick}%
              </span>
            ))}
          </div>
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            Steps of {CUT_STEP}% · use the arrow keys to adjust
          </p>
        </div>
      </section>

      <section
        aria-labelledby="sim-outcome"
        className="flex flex-col gap-(--space-3)"
      >
        <div className="flex flex-wrap items-baseline gap-x-(--space-2)">
          <h2
            id="sim-outcome"
            className="text-(--color-brand-accent) uppercase [font:var(--font-mono-caption)]"
          >
            Estimated outcome
          </h2>
          <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            Health formula v{formulaVersion} · no AI model involved
          </span>
        </div>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          How health changes as delays fall. Your choice is highlighted.
        </p>
        <table className="w-full border-collapse">
          <caption className="sr-only">
            Delayed deliveries, delivery score and health for each cut
          </caption>
          <thead>
            <tr className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
              <th
                scope="col"
                className="pb-(--space-2) text-left font-[inherit]"
              >
                Cut delays by
              </th>
              <th
                scope="col"
                className={cn(NUM, 'pb-(--space-2) font-[inherit]')}
              >
                Delayed
              </th>
              <th
                scope="col"
                className={cn(NUM, 'pb-(--space-2) font-[inherit]')}
              >
                Delivery
              </th>
              <th
                scope="col"
                className={cn(NUM, 'pb-(--space-2) font-[inherit]')}
              >
                Health
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const chosen = row.cut === cut;
              return (
                <tr
                  key={row.cut}
                  aria-current={chosen ? 'true' : undefined}
                  className={cn(
                    'h-(--space-10) border-t border-(--color-border-subtle)',
                    chosen && 'bg-(--color-brand-tint-subtle)',
                  )}
                >
                  <th
                    scope="row"
                    className={cn(
                      'text-left text-(--color-text-primary)',
                      chosen
                        ? 'pl-(--space-2) [font:var(--font-body-emphasis)]'
                        : '[font:var(--font-body)]',
                    )}
                  >
                    {row.cut}%
                    {row.cut === 0 &&
                      (periodLabel === 'last 30 days'
                        ? ' (now)'
                        : ' (observed)')}
                    {chosen && <span className="sr-only"> (your choice)</span>}
                  </th>
                  <td
                    className={cn(
                      NUM,
                      'text-(--color-text-secondary) tabular-nums! [font:var(--font-figure-label)]',
                    )}
                  >
                    {row.delayed.toLocaleString('en-GB')}
                  </td>
                  <td
                    className={cn(
                      NUM,
                      'text-(--color-text-secondary) tabular-nums! [font:var(--font-figure-label)]',
                    )}
                  >
                    {row.delivery}
                  </td>
                  <td
                    className={cn(
                      NUM,
                      'text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]',
                      chosen && 'pr-(--space-2)',
                    )}
                  >
                    {/* Bold on a child: the [font:] shorthand on the cell
                        would override a weight set beside it. */}
                    <span className="font-bold">{row.health}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {note && (
          <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
            {note}
          </p>
        )}
      </section>

      <section
        aria-labelledby="sim-excluded"
        className="flex flex-col gap-(--space-1)"
      >
        <h2 id="sim-excluded" className={KICKER}>
          Not included
        </h2>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          Knock-on effects on stock, complaints or cash, and whether a {cut}%
          cut is achievable.
        </p>
      </section>
    </div>
  );
}
