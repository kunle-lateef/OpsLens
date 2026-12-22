'use client';

import { useState } from 'react';
import {
  EvidenceKindTag,
  EvidenceRecordsButton,
} from '@/components/issues/EvidenceRecords';
import { ChevronDown, ChevronUp } from '@/components/ui/icons';
import { evidenceKind } from '@/lib/evidence-records';
import { formatEvidenceValue, formatNumber } from '@/lib/brief-format';
import { formatChange } from '@/lib/issue-detail';
import { cn } from '@/lib/cn';

export type EvidenceItem = {
  id: string;
  sourceType: string;
  description: string;
  metricValue: number | null;
  comparisonValue: number | null;
  period: string | null;
  /**
   * Records this row cites (UX audit item 5): a count when OpsLens checked
   * its references, null when it was written before that. Leave it out
   * where records aren't offered.
   */
  recordCount?: number | null;
  /** A contributing factor: marked as supporting the likely cause. */
  supportsCause?: boolean;
};

type EvidencePanelProps = {
  evidence: EvidenceItem[];
  /**
   * 'panel' (default): the collapsible panel.
   * 'rows': always-visible label / value rows with no toggle, for a
   * recommendation summary (Morning Brief) — the reasons sit right under the
   * recommendation they support, so there's nothing to collapse.
   * 'table': the full evidence table on Issue Detail (Figma 293:404) —
   * signal, value, what it's compared with and the change. On phones each
   * row folds the comparison and change into a line under the signal.
   */
  variant?: 'panel' | 'rows' | 'table';
  className?: string;
};

/**
 * The only component that should render the supporting evidence behind an
 * Insight, root-cause explanation, or Recommendation — see
 * design-system.md's EvidencePanel section and component-builder/SKILL.md's
 * Trust-Model-Aware Components: evidence is never optional or hidden behind
 * a hover. Starts expanded by default (the stricter of the two documented
 * options — "visible in the default state, or reachable with exactly one
 * click"); the collapse toggle is for managing density on a page with many
 * evidence items, not for hiding evidence's existence.
 */
export function EvidencePanel({
  evidence,
  variant = 'panel',
  className,
}: EvidencePanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  if (evidence.length === 0) return null;

  const hasRecords = evidence.some((item) => item.recordCount !== undefined);

  if (variant === 'table') {
    const headCell =
      'pb-(--space-2) text-right font-normal text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]';
    return (
      <table className={cn('w-full border-collapse', className)}>
        <caption className="sr-only">Evidence</caption>
        <thead className="hidden md:table-header-group">
          <tr className="border-b border-(--color-border-subtle)">
            <th scope="col" className={cn(headCell, 'text-left')}>
              Signal
            </th>
            <th scope="col" className={cn(headCell, 'w-(--space-20)')}>
              Value
            </th>
            <th scope="col" className={cn(headCell, 'w-(--space-36)')}>
              Compared with
            </th>
            <th scope="col" className={cn(headCell, 'w-(--space-20)')}>
              Change
            </th>
            {hasRecords && (
              <th scope="col" className={cn(headCell, 'w-(--space-32)')}>
                Records
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {evidence.map((item) => {
            const comparison =
              item.comparisonValue === null
                ? null
                : formatNumber(item.comparisonValue);
            const change = formatChange(item.metricValue, item.comparisonValue);
            const kind = evidenceKind(item.metricValue);
            const phoneLine = [
              comparison && 'was ' + comparison,
              change,
              item.period,
            ]
              .filter(Boolean)
              .join(' · ');
            const note = item.supportsCause
              ? 'Supports the likely cause'
              : null;
            return (
              <tr
                key={item.id}
                className="border-t border-(--color-border-subtle) align-top"
              >
                <td className="py-(--space-3) pr-(--space-3)">
                  <span className="block text-(--color-text-primary) [font:var(--font-body)]">
                    {hasRecords && (
                      <EvidenceKindTag kind={kind} className="mr-(--space-2)" />
                    )}
                    {item.description}
                  </span>
                  {(item.period || note) && (
                    <span className="hidden text-(--color-text-tertiary) [font:var(--font-caption)] md:block">
                      {[item.period, note].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {(phoneLine || note) && (
                    <span className="block text-(--color-text-tertiary) [font:var(--font-caption)] md:hidden">
                      {[phoneLine, note].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {hasRecords && (
                    <EvidenceRecordsButton
                      evidenceId={item.id}
                      count={item.recordCount ?? null}
                      className="mt-(--space-1) inline-block md:hidden"
                    />
                  )}
                </td>
                {kind === 'Observation' && hasRecords ? (
                  // An observation has no single number, so it says so
                  // once instead of three dashes.
                  <td
                    colSpan={3}
                    className="py-(--space-3) text-right text-(--color-text-tertiary) [font:var(--font-caption)] max-md:hidden"
                  >
                    No single number
                  </td>
                ) : (
                  <>
                    <td className="py-(--space-3) text-right text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]">
                      {item.metricValue === null
                        ? '—'
                        : formatNumber(item.metricValue)}
                    </td>
                    <td className="hidden py-(--space-3) pl-(--space-3) text-right text-(--color-text-tertiary) tabular-nums [font:var(--font-caption)] md:table-cell">
                      {comparison ?? '—'}
                    </td>
                    <td className="hidden py-(--space-3) pl-(--space-3) text-right text-(--color-text-secondary) tabular-nums! [font:var(--font-figure-label)] md:table-cell">
                      {change ?? '—'}
                    </td>
                  </>
                )}
                {hasRecords && (
                  <td className="hidden py-(--space-3) pl-(--space-3) text-right md:table-cell">
                    <EvidenceRecordsButton
                      evidenceId={item.id}
                      count={item.recordCount ?? null}
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  if (variant === 'rows') {
    return (
      <ul aria-label="Evidence" className={cn('flex flex-col', className)}>
        {evidence.map((item) => {
          const value = formatEvidenceValue(
            item.metricValue,
            item.comparisonValue,
          );
          return (
            <li
              key={item.id}
              className="flex items-start justify-between gap-(--space-4) border-t border-(--color-border-subtle) py-(--space-2-5)"
            >
              <span className="flex flex-col gap-(--space-0-5)">
                <span className="text-(--color-text-secondary) [font:var(--font-body)]">
                  {item.recordCount !== undefined && (
                    <EvidenceKindTag
                      kind={evidenceKind(item.metricValue)}
                      className="mr-(--space-2)"
                    />
                  )}
                  {item.description}
                </span>
                {item.supportsCause && (
                  <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                    Supports the likely cause
                  </span>
                )}
              </span>
              {(value || item.recordCount !== undefined) && (
                <span className="flex shrink-0 flex-col items-end gap-(--space-0-5)">
                  {value && (
                    <span className="text-right text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]">
                      {value}
                    </span>
                  )}
                  {item.recordCount !== undefined && (
                    <EvidenceRecordsButton
                      evidenceId={item.id}
                      count={item.recordCount}
                    />
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div
      className={cn(
        'rounded-(--radius-md) border border-(--color-border-subtle) bg-(--color-surface-elevated)',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between p-(--space-3) text-(--color-text-primary) [font:var(--font-h3)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
        aria-expanded={isExpanded}
      >
        Evidence ({evidence.length})
        {isExpanded ? (
          <ChevronUp aria-hidden="true" className="h-4 w-4" />
        ) : (
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
        )}
      </button>

      {isExpanded && (
        <ul className="flex flex-col gap-(--space-2) border-t border-(--color-border-subtle) p-(--space-3)">
          {evidence.map((item) => (
            <li key={item.id} className="flex flex-col gap-(--space-0-5)">
              <span className="text-(--color-text-primary) [font:var(--font-body)]">
                {item.description}
              </span>
              <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                {item.sourceType}
                {item.period ? ` · ${item.period}` : ''}
                {item.metricValue !== null
                  ? ` · value: ${item.metricValue}`
                  : ''}
                {item.comparisonValue !== null
                  ? ` · baseline: ${item.comparisonValue}`
                  : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
