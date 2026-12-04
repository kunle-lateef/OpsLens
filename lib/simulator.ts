import {
  calculateHealthScore,
  HEALTH_SCORE_WEIGHTS,
  type HealthComponentKey,
  type HealthScoreInputs,
} from '@/lib/health-score';

// Pure logic for the Scenario Simulator (Figma "Simulator — What-if",
// 95:393). Every number is calculateHealthScore run again with one input
// changed — the same versioned formula the Morning Brief uses, never a
// model call or a forecast. No database access, so it's unit-tested.

export const CUT_STEP = 5;
/** The rows the outcome table always shows; the chosen cut is added. */
export const OUTCOME_CUTS = [0, 10, 25, 50, 100] as const;
export const DEFAULT_CUT = 25;

export type CutOutcome = {
  cut: number;
  delayed: number;
  /** The delivery part's score, 0–100. */
  delivery: number;
  health: number;
};

/** Delayed deliveries left after cutting them by `cut` percent. */
export function delayedAfterCut(delayed: number, cut: number): number {
  return Math.round(delayed * (1 - cut / 100));
}

/**
 * Health with delayed deliveries cut by `cut` percent, volume and every
 * other input unchanged. Null when there's no delivery data to change.
 */
export function simulateDeliveryCut(
  inputs: HealthScoreInputs,
  cut: number,
): CutOutcome | null {
  if (inputs.delivery.totalDeliveries === 0) return null;
  const delayed = delayedAfterCut(inputs.delivery.delayedDeliveries, cut);
  const result = calculateHealthScore({
    ...inputs,
    delivery: { ...inputs.delivery, delayedDeliveries: delayed },
  });
  const delivery = result.components.delivery.score;
  if (delivery === null || result.overall === null) return null;
  return { cut, delayed, delivery, health: result.overall };
}

/** The fixed rows plus the chosen cut, in order, each once. */
export function outcomeRows(
  inputs: HealthScoreInputs,
  chosen: number,
): CutOutcome[] {
  const cuts = [...new Set<number>([...OUTCOME_CUTS, chosen])].sort(
    (a, b) => a - b,
  );
  return cuts.flatMap((cut) => {
    const row = simulateDeliveryCut(inputs, cut);
    return row ? [row] : [];
  });
}

/** The parts of the score other than delivery that have data. */
export function otherScoredParts(inputs: HealthScoreInputs): number {
  const { components } = calculateHealthScore(inputs);
  return (Object.keys(HEALTH_SCORE_WEIGHTS) as HealthComponentKey[]).filter(
    (key) => key !== 'delivery' && components[key].score !== null,
  ).length;
}

/**
 * The line under the table: how far delivery alone can take health. Says
 * so plainly when the other parts are what hold it back.
 */
export function ceilingNote(inputs: HealthScoreInputs): string | null {
  const best = simulateDeliveryCut(inputs, 100);
  if (!best) return null;
  const others = otherScoredParts(inputs);
  if (others === 0 || best.health >= 100) {
    return `With every delivery on time, health would reach ${best.health}.`;
  }
  const parts = others === 1 ? 'the other part' : `the other ${others} parts`;
  return `Even with every delivery on time, health tops out at ${best.health} — ${parts} would need to improve too.`;
}

/** The share of deliveries delayed, as a whole percent. */
export function delayedShare(inputs: HealthScoreInputs): number {
  const { totalDeliveries, delayedDeliveries } = inputs.delivery;
  return totalDeliveries === 0
    ? 0
    : Math.round((delayedDeliveries / totalDeliveries) * 100);
}

/** "about 175 fewer", "1 fewer", "none fewer". */
export function fewerText(delayed: number, cut: number): string {
  const fewer = delayed - delayedAfterCut(delayed, cut);
  if (fewer === 0) return 'none fewer';
  return `about ${fewer.toLocaleString('en-GB')} fewer`;
}

/** Keeps a cut in 0–100 on the slider's 5% steps. */
export function clampCut(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CUT;
  const stepped = Math.round(value / CUT_STEP) * CUT_STEP;
  return Math.min(100, Math.max(0, stepped));
}
