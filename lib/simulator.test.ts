import { describe, expect, it } from 'vitest';

import type { HealthScoreInputs } from '@/lib/health-score';

import {
  ceilingNote,
  clampCut,
  delayedAfterCut,
  delayedShare,
  fewerText,
  otherScoredParts,
  outcomeRows,
  simulateDeliveryCut,
} from './simulator';

// 699 of 2,184 delayed, as in the Figma design.
const inputs: HealthScoreInputs = {
  delivery: { totalDeliveries: 2184, delayedDeliveries: 699 },
  inventory: { totalInventoryItems: 40, lowStockEvents: 2 }, // 80
  customer: { totalOrders: 1000, complaints: 50 }, // 95
  financial: { totalInvoicedAmount: 1000, overdueAmount: 300 }, // 70
  incident: { totalEvents: 100, highSeverityEvents: 4 }, // 80
};

const deliveryOnly: HealthScoreInputs = {
  delivery: { totalDeliveries: 100, delayedDeliveries: 40 },
  inventory: { totalInventoryItems: 0, lowStockEvents: 0 },
  customer: { totalOrders: 0, complaints: 0 },
  financial: { totalInvoicedAmount: 0, overdueAmount: 0 },
  incident: { totalEvents: 0, highSeverityEvents: 0 },
};

describe('simulateDeliveryCut', () => {
  it('changes only delayed deliveries and reruns the formula', () => {
    expect(simulateDeliveryCut(inputs, 0)).toEqual({
      cut: 0,
      delayed: 699,
      delivery: 68,
      health: 79,
    });
    expect(simulateDeliveryCut(inputs, 25)).toEqual({
      cut: 25,
      delayed: 524,
      delivery: 76,
      health: 80,
    });
    expect(simulateDeliveryCut(inputs, 100)).toEqual({
      cut: 100,
      delayed: 0,
      delivery: 100,
      health: 85,
    });
  });

  it('returns null with no deliveries to change', () => {
    expect(
      simulateDeliveryCut(
        { ...inputs, delivery: { totalDeliveries: 0, delayedDeliveries: 0 } },
        25,
      ),
    ).toBeNull();
  });
});

describe('outcomeRows', () => {
  it('shows the fixed cuts, each once, when the choice is one of them', () => {
    expect(outcomeRows(inputs, 25).map((r) => r.cut)).toEqual([
      0, 10, 25, 50, 100,
    ]);
  });

  it('adds the chosen cut in order', () => {
    expect(outcomeRows(inputs, 35).map((r) => r.cut)).toEqual([
      0, 10, 25, 35, 50, 100,
    ]);
  });
});

describe('ceilingNote', () => {
  it('names the other parts holding health back', () => {
    expect(otherScoredParts(inputs)).toBe(4);
    expect(ceilingNote(inputs)).toBe(
      'Even with every delivery on time, health tops out at 85 — the other 4 parts would need to improve too.',
    );
  });

  it('gives no note when delivery is the only part with data', () => {
    // Formula v2 shows no health score from fewer than 3 parts, so there's
    // no ceiling to describe; the page explains why instead.
    expect(ceilingNote(deliveryOnly)).toBeNull();
  });
});

describe('wording helpers', () => {
  it('rounds delayed counts and shares', () => {
    expect(delayedAfterCut(699, 25)).toBe(524);
    expect(delayedShare(inputs)).toBe(32);
  });

  it('describes how many fewer', () => {
    expect(fewerText(699, 25)).toBe('about 175 fewer');
    expect(fewerText(699, 0)).toBe('none fewer');
  });

  it('keeps cuts on 5% steps within 0–100', () => {
    expect(clampCut(23)).toBe(25);
    expect(clampCut(-10)).toBe(0);
    expect(clampCut(140)).toBe(100);
    expect(clampCut(Number.NaN)).toBe(25);
  });
});
