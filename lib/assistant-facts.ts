// The numbered facts the Ask page answers from. Pure — the counts come in
// already queried (lib/ai/assistant-context.ts) and leave as display-ready
// Facts, so the model only ever picks facts; it never writes a number the
// page shows. See lib/assistant.ts.

import type { Fact } from '@/lib/assistant';
import { formatMoney } from '@/lib/brief-format';

export type AssistantCounts = {
  health: { score: number | null; version: number | null };
  deliveries: { delayedThisWeek: number; delayedLastWeek: number };
  orders: { thisWeek: number; lastWeek: number };
  complaints: {
    thisWeek: number;
    lastWeek: number;
    /** Last 30 days, most common first. */
    byCategory: { category: string; count: number }[];
  };
  invoices: {
    overdueByCurrency: { currency: string; amount: number; count: number }[];
    /** Largest first. */
    largestOverdue: {
      customer: string;
      amount: number;
      currency: string;
      dueAt: Date | null;
    }[];
  };
  inventory: { lines: number; atOrBelowReorder: number; atZero: number };
};

const n = (value: number) => value.toLocaleString('en-GB');

function day(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

type Draft = Omit<Fact, 'ref'>;

export function buildFacts(counts: AssistantCounts): Fact[] {
  const drafts: Draft[] = [];

  if (counts.health.score !== null) {
    drafts.push({
      label: 'Operational Health Score',
      value: n(Math.round(counts.health.score)),
      baseline: null,
      source: `Health score v${counts.health.version ?? 1}`,
      href: '/overview',
    });
  }

  drafts.push(
    {
      label: 'Late deliveries, last 7 days',
      value: n(counts.deliveries.delayedThisWeek),
      baseline: `${n(counts.deliveries.delayedLastWeek)} the 7 days before`,
      source: 'Deliveries',
      href: '/data',
    },
    {
      label: 'Orders placed, last 7 days',
      value: n(counts.orders.thisWeek),
      baseline: `${n(counts.orders.lastWeek)} the 7 days before`,
      source: 'Orders',
      href: '/data',
    },
    {
      label: 'Complaints, last 7 days',
      value: n(counts.complaints.thisWeek),
      baseline: `${n(counts.complaints.lastWeek)} the 7 days before`,
      source: 'Complaints',
      href: '/data',
    },
  );

  for (const { category, count } of counts.complaints.byCategory) {
    drafts.push({
      label: `Complaints about ${category.toLowerCase()}, last 30 days`,
      value: n(count),
      baseline: null,
      source: 'Complaints',
      href: '/data',
    });
  }

  if (counts.invoices.overdueByCurrency.length === 0) {
    drafts.push({
      label: 'Overdue invoices',
      value: '0',
      baseline: null,
      source: 'Invoices',
      href: '/data',
    });
  }
  for (const { currency, amount, count } of counts.invoices.overdueByCurrency) {
    drafts.push({
      label: `Owed on overdue invoices (${currency})`,
      value: formatMoney(amount, currency),
      baseline: `${n(count)} ${count === 1 ? 'invoice' : 'invoices'}`,
      source: 'Invoices',
      href: '/data',
    });
  }
  for (const invoice of counts.invoices.largestOverdue) {
    drafts.push({
      label: `Overdue from ${invoice.customer}`,
      value: formatMoney(invoice.amount, invoice.currency),
      baseline: invoice.dueAt ? `due ${day(invoice.dueAt)}` : null,
      source: 'Invoices',
      href: '/data',
    });
  }

  if (counts.inventory.lines > 0) {
    drafts.push(
      {
        label: 'Stock lines at or below reorder level',
        value: n(counts.inventory.atOrBelowReorder),
        baseline: `of ${n(counts.inventory.lines)} stock lines`,
        source: 'Inventory',
        href: '/data',
      },
      {
        label: 'Stock lines at zero',
        value: n(counts.inventory.atZero),
        baseline: `of ${n(counts.inventory.lines)} stock lines`,
        source: 'Inventory',
        href: '/data',
      },
    );
  }

  return drafts.map((draft, index) => ({ ref: `F${index + 1}`, ...draft }));
}

/** "F1 | Late deliveries, last 7 days: 14 (9 the 7 days before) [Deliveries]" */
export function factLine(fact: Fact): string {
  return `${fact.ref} | ${fact.label}: ${fact.value}${fact.baseline ? ` (${fact.baseline})` : ''} [${fact.source}]`;
}
