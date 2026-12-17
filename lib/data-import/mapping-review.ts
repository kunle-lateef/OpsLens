// The Map columns step (Figma "Data — Map columns"): how columns are grouped
// for review and what the quality preview says. Pure, so it's unit-tested.
//
// Suggestions are deterministic (lib/data-import/suggest-mapping.ts): 0.95
// for an exact field name or synonym, 0.9 for a label match, 0.6 for a
// partial match. Exact and label matches are shown as "Matched by name";
// partial matches must be confirmed or changed before the import can run.

import { TARGET_FIELDS, targetKey } from '@/lib/data-import/target-fields';

/** At or above this, a suggestion is a name match, not a guess. */
export const NAME_MATCH_CONFIDENCE = 0.9;

export const UNMAPPED = '__unmapped__';

export type ReviewMapping = {
  id: string;
  sourceField: string;
  targetEntity: string | null;
  targetField: string | null;
  confidence: number | null;
  sampleValues: string[];
  emptyCount: number | null;
  /** Already confirmed, e.g. when coming back from the review step. */
  confirmedByUser?: boolean;
};

export type MappingGroup = 'matched' | 'check' | 'unmapped';

export function suggestedKey(mapping: ReviewMapping): string {
  return mapping.targetEntity && mapping.targetField
    ? targetKey(mapping.targetEntity, mapping.targetField)
    : UNMAPPED;
}

/** Where a column starts out, from its suggestion alone. */
export function mappingGroup(mapping: ReviewMapping): MappingGroup {
  if (suggestedKey(mapping) === UNMAPPED) return 'unmapped';
  if ((mapping.confidence ?? 0) >= NAME_MATCH_CONFIDENCE) return 'matched';
  return 'check';
}

const LABEL_BY_KEY = new Map(
  TARGET_FIELDS.map((t) => [targetKey(t.entity, t.field), t]),
);

/** "Delivered date"; null for UNMAPPED or an unknown key. */
export function targetLabel(key: string): string | null {
  const target = LABEL_BY_KEY.get(key);
  return target ? target.label : null;
}

/**
 * Suggestions still waiting on the user: a partial match that hasn't been
 * confirmed and is still set to what was suggested.
 */
export function unresolvedChecks(
  mappings: ReviewMapping[],
  selections: Record<string, string>,
  confirmed: ReadonlySet<string>,
): ReviewMapping[] {
  return mappings.filter(
    (m) =>
      mappingGroup(m) === 'check' &&
      !confirmed.has(m.id) &&
      selections[m.id] === suggestedKey(m),
  );
}

export type EmptyWarning = {
  sourceField: string;
  target: string;
  emptyCount: number;
};

export type QualityPreview = {
  mappedColumns: number;
  /** Filled cells ÷ all cells across the mapped columns; null when unknown. */
  completeness: number | null;
  warnings: EmptyWarning[];
};

/**
 * What importing with the current choices would bring in. Completeness is
 * filled cells over all cells in the mapped columns only — unmapped columns
 * aren't imported, so their gaps don't count. Unknown when the file's row
 * count or a mapped column's empty count wasn't recorded (imports from
 * before samples were stored).
 */
export function qualityPreview(
  mappings: ReviewMapping[],
  selections: Record<string, string>,
  rowCount: number | null,
): QualityPreview {
  const mapped = mappings.filter((m) => selections[m.id] !== UNMAPPED);
  const warnings = mapped
    .filter((m) => (m.emptyCount ?? 0) > 0)
    .map((m) => ({
      sourceField: m.sourceField,
      target: targetLabel(selections[m.id]) ?? selections[m.id],
      emptyCount: m.emptyCount!,
    }))
    .sort((a, b) => b.emptyCount - a.emptyCount);

  const known =
    rowCount !== null &&
    rowCount > 0 &&
    mapped.length > 0 &&
    mapped.every((m) => m.emptyCount !== null);
  const completeness = known
    ? 1 -
      mapped.reduce((sum, m) => sum + m.emptyCount!, 0) /
        (rowCount * mapped.length)
    : null;

  return { mappedColumns: mapped.length, completeness, warnings };
}

/**
 * Columns pointed at the same target. normalize.ts keeps one value per row
 * (the last non-empty column wins), so the user should pick one.
 */
export function duplicateTargets(
  mappings: ReviewMapping[],
  selections: Record<string, string>,
): Map<string, string[]> {
  const byTarget = new Map<string, string[]>();
  for (const m of mappings) {
    const key = selections[m.id];
    if (key === UNMAPPED) continue;
    byTarget.set(key, [...(byTarget.get(key) ?? []), m.sourceField]);
  }
  return new Map([...byTarget].filter(([, fields]) => fields.length > 1));
}
