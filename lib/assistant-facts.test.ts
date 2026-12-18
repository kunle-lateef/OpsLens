import { describe, expect, it } from 'vitest';

import {
  MAX_EVIDENCE_FACTS,
  buildFacts,
  evidenceFacts,
  factLine,
  type AssistantCounts,
  type EvidenceRow,
} from './assistant-facts';

const counts: AssistantCounts = {
  health: { score: 68.4, version: 1 },
  deliveries: { delayedThisWeek: 14, delayedLastWeek: 9 },
  orders: { thisWeek: 1204, lastWeek: 1180 },
  complaints: {
    thisWeek: 6,
    lastWeek: 2,
    byCategory: [{ category: 'Late delivery', count: 11 }],
  },
  invoices: {
    overdueByCurrency: [{ currency: 'NGN', amount: 1_250_000, count: 4 }],
    largestOverdue: [
      {
        customer: 'Bamidele Stores',
        amount: 450_000,
        currency: 'NGN',
        dueAt: new Date('2026-11-12T00:00:00Z'),
      },
    ],
  },
  inventory: { lines: 40, atOrBelowReorder: 3, atZero: 1 },
  recordsThrough: [],
};

describe('buildFacts', () => {
  it('ends with where each kind of record runs through, keeping earlier numbers', () => {
    const plain = buildFacts(counts);
    const facts = buildFacts({
      ...counts,
      recordsThrough: [
        { source: 'Deliveries', through: new Date('2026-09-13T15:00:00Z') },
      ],
    });
    expect(facts.slice(0, plain.length)).toEqual(plain);
    expect(factLine(facts.at(-1)!)).toBe(
      `F${plain.length + 1} | Deliveries recorded through: 13 Sept [Deliveries]`,
    );
  });

  it('numbers facts in order with values, baselines and sources', () => {
    const facts = buildFacts(counts);
    expect(facts.map((f) => f.ref)).toEqual(facts.map((_, i) => `F${i + 1}`));
    const late = facts.find((f) => f.label.startsWith('Late deliveries'))!;
    expect(late).toMatchObject({
      value: '14',
      baseline: '9 the 7 days before',
      source: 'Deliveries',
    });
    expect(
      facts.find((f) => f.label === 'Operational Health Score')?.value,
    ).toBe('68');
    expect(
      facts.find((f) => f.label === 'Overdue from Bamidele Stores')?.baseline,
    ).toBe('due 12 Nov');
    expect(
      facts.find(
        (f) => f.label === 'Complaints about late delivery, last 30 days',
      )?.value,
    ).toBe('11');
  });

  it('says plainly when nothing is overdue and skips empty stock', () => {
    const facts = buildFacts({
      ...counts,
      health: { score: null, version: null },
      invoices: { overdueByCurrency: [], largestOverdue: [] },
      inventory: { lines: 0, atOrBelowReorder: 0, atZero: 0 },
    });
    expect(facts.find((f) => f.label === 'Overdue invoices')?.value).toBe('0');
    expect(facts.some((f) => f.source === 'Inventory')).toBe(false);
    expect(facts.some((f) => f.label === 'Operational Health Score')).toBe(
      false,
    );
  });
});

describe('factLine', () => {
  it('formats a fact for the prompt', () => {
    const [first] = buildFacts({
      ...counts,
      health: { score: null, version: null },
    });
    expect(factLine(first)).toBe(
      'F1 | Late deliveries, last 7 days: 14 (9 the 7 days before) [Deliveries]',
    );
  });
});

describe('evidenceFacts', () => {
  const row = (o: Partial<EvidenceRow>): EvidenceRow => ({
    description: 'Delayed deliveries over 30 days',
    metricValue: 14,
    comparisonValue: 6,
    period: 'last 30 days',
    ...o,
  });

  it('numbers on from the counted facts and links to the evidence', () => {
    expect(evidenceFacts([row({})], 'issue-1', 7)).toEqual([
      {
        ref: 'F8',
        label: 'Delayed deliveries over 30 days',
        value: '14',
        baseline: 'was 6 · last 30 days',
        source: 'Evidence on this issue',
        href: '/issues/issue-1#evidence-heading',
      },
    ]);
  });

  it('skips rows with no value and caps how many are cited', () => {
    const rows = [
      row({ metricValue: null }),
      ...Array.from({ length: 12 }, (_, i) =>
        row({ metricValue: i + 0.256, comparisonValue: null }),
      ),
    ];
    const facts = evidenceFacts(rows, 'issue-1', 0);
    expect(facts).toHaveLength(MAX_EVIDENCE_FACTS);
    expect(facts[0]).toMatchObject({
      ref: 'F1',
      value: '0.26',
      baseline: null,
    });
  });

  it('shortens long descriptions', () => {
    const [fact] = evidenceFacts(
      [row({ description: 'x'.repeat(300) })],
      'issue-1',
      0,
    );
    expect(fact.label.length).toBeLessThanOrEqual(140);
    expect(fact.label.endsWith('…')).toBe(true);
  });
});
