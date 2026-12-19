'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { confirmMappings } from '@/app/(dashboard)/data/actions';
import { CancelImportButton } from '@/components/data/ImportReview';
import { Button } from '@/components/ui/Button';
import { CheckCircle2, ChevronDown, ChevronUp } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import {
  UNMAPPED,
  duplicateTargets,
  mappingGroup,
  qualityPreview,
  suggestedKey,
  targetLabel,
  unresolvedChecks,
  type ReviewMapping,
} from '@/lib/data-import/mapping-review';
import { TARGET_FIELDS, targetKey } from '@/lib/data-import/target-fields';
import { withArticle } from '@/lib/data-sources';

const KICKER = 'uppercase [font:var(--font-mono-caption)]';
const ENTITIES = [...new Set(TARGET_FIELDS.map((t) => t.entity))];

function count(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
}

function TargetSelect({
  mapping,
  value,
  onChange,
}: {
  mapping: ReviewMapping;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={`Where ${mapping.sourceField} goes`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-(--space-9) w-full rounded-(--radius-md) border border-(--color-border-control) bg-(--color-surface-elevated) px-(--space-2) text-(--color-text-primary) [font:var(--font-body)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none sm:w-(--space-56)"
    >
      <option value={UNMAPPED}>Don’t import</option>
      {ENTITIES.map((entity) => (
        <optgroup key={entity} label={entity}>
          {TARGET_FIELDS.filter((t) => t.entity === entity).map((t) => (
            <option
              key={targetKey(t.entity, t.field)}
              value={targetKey(t.entity, t.field)}
            >
              {t.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function ColumnFacts({
  mapping,
  rowCount,
}: {
  mapping: ReviewMapping;
  rowCount: number | null;
}) {
  const empty = mapping.emptyCount;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-(--space-0-5)">
      <span className="truncate text-(--color-text-primary) [font:var(--font-mono-label)]">
        {mapping.sourceField}
      </span>
      <span className="truncate text-(--color-text-tertiary) [font:var(--font-caption)]">
        {mapping.sampleValues.length > 0
          ? `e.g. ${mapping.sampleValues.join(' · ')}`
          : empty !== null && rowCount !== null && empty >= rowCount
            ? 'Every row is empty'
            : 'No examples saved for this file'}
        {empty !== null && empty > 0 && empty < (rowCount ?? Infinity) && (
          <span className="text-(--color-high)">
            {' '}
            · {count(empty, 'empty row')}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Map columns (Figma "Data — Map columns"): every column in the file,
 * grouped by how sure the suggestion is, with examples from the file and a
 * preview of what importing would bring in. Partial-match suggestions must
 * be confirmed or changed first — nothing is guessed silently.
 */
export function MappingReviewForm({
  dataImportId,
  mappings,
  rowCount,
}: {
  dataImportId: string;
  mappings: ReviewMapping[];
  /** Rows detected in the file; null when it wasn't recorded. */
  rowCount: number | null;
}) {
  const router = useRouter();
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    Object.fromEntries(mappings.map((m) => [m.id, suggestedKey(m)])),
  );
  const [confirmed, setConfirmed] = useState<Set<string>>(
    () => new Set(mappings.filter((m) => m.confirmedByUser).map((m) => m.id)),
  );
  const [showMatched, setShowMatched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matched = mappings.filter((m) => mappingGroup(m) === 'matched');
  const checks = mappings.filter((m) => mappingGroup(m) === 'check');
  const unmapped = mappings.filter((m) => mappingGroup(m) === 'unmapped');

  const unresolved = unresolvedChecks(mappings, selections, confirmed);
  const preview = useMemo(
    () => qualityPreview(mappings, selections, rowCount),
    [mappings, selections, rowCount],
  );
  const duplicates = duplicateTargets(mappings, selections);
  const canImport =
    unresolved.length === 0 &&
    duplicates.size === 0 &&
    preview.mappedColumns > 0;

  const select = (id: string, value: string) =>
    setSelections((prev) => ({ ...prev, [id]: value }));

  async function handleConfirm() {
    setIsSubmitting(true);
    setError(null);
    const result = await confirmMappings({
      dataImportId,
      mappings: mappings.map((m) => {
        const selection = selections[m.id];
        if (selection === UNMAPPED) {
          return { mappingId: m.id, targetEntity: null, targetField: null };
        }
        const [targetEntity, targetField] = selection.split('.');
        return { mappingId: m.id, targetEntity, targetField };
      }),
    });
    if (!result.ok) {
      setError(result.error.message);
      setIsSubmitting(false);
      return;
    }
    router.refresh();
  }

  const rowClass =
    'flex flex-wrap items-center gap-x-(--space-4) gap-y-(--space-2) border-t border-(--color-border-subtle) py-(--space-3)';

  return (
    <div className="flex flex-col gap-(--space-8)">
      {checks.length > 0 && (
        <section aria-labelledby="map-check">
          <h2
            id="map-check"
            className={cn(KICKER, 'pb-(--space-1) text-(--color-high)')}
          >
            Check these suggestions · {checks.length}
          </h2>
          <p className="pb-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
            The column names only partly match, so confirm each one or choose
            where it really goes.
          </p>
          <ul>
            {checks.map((m) => {
              const isUnresolved = unresolved.some((u) => u.id === m.id);
              const changed = selections[m.id] !== suggestedKey(m);
              return (
                <li key={m.id} className={rowClass}>
                  <ColumnFacts mapping={m} rowCount={rowCount} />
                  <span className="flex w-full flex-col gap-(--space-1) sm:w-auto">
                    {isUnresolved ? (
                      <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                        Maybe{' '}
                        <span className="text-(--color-text-primary)">
                          {targetLabel(suggestedKey(m))}
                        </span>
                        ?
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-(--space-1) text-(--color-text-secondary) [font:var(--font-caption)]">
                        <CheckCircle2
                          size={14}
                          aria-hidden="true"
                          className="text-(--color-success)"
                        />
                        {changed ? 'Changed' : 'Confirmed'}
                      </span>
                    )}
                    <span className="flex items-center gap-(--space-2)">
                      <TargetSelect
                        mapping={m}
                        value={selections[m.id]}
                        onChange={(value) => select(m.id, value)}
                      />
                      {isUnresolved && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setConfirmed((prev) => new Set(prev).add(m.id))
                          }
                        >
                          Confirm
                        </Button>
                      )}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {matched.length > 0 && (
        <section aria-labelledby="map-matched">
          <div className="flex items-center gap-(--space-2) pb-(--space-2)">
            <h2
              id="map-matched"
              className={cn(KICKER, 'flex-1 text-(--color-text-tertiary)')}
            >
              Matched by name · {matched.length}
            </h2>
            <button
              type="button"
              aria-expanded={showMatched}
              aria-controls="map-matched-list"
              onClick={() => setShowMatched((v) => !v)}
              className="inline-flex items-center gap-(--space-1) rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
            >
              {showMatched ? 'Hide' : 'Show'}
              {showMatched ? (
                <ChevronUp size={16} aria-hidden="true" />
              ) : (
                <ChevronDown size={16} aria-hidden="true" />
              )}
            </button>
          </div>
          {!showMatched && (
            <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              {matched
                .slice(0, 4)
                .map((m) => m.sourceField)
                .join(', ')}
              {matched.length > 4 && ` and ${matched.length - 4} more`} — each
              matched a field name exactly.
            </p>
          )}
          {showMatched && (
            <ul id="map-matched-list">
              {matched.map((m) => (
                <li key={m.id} className={rowClass}>
                  <ColumnFacts mapping={m} rowCount={rowCount} />
                  <TargetSelect
                    mapping={m}
                    value={selections[m.id]}
                    onChange={(value) => select(m.id, value)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {unmapped.length > 0 && (
        <section aria-labelledby="map-unmapped">
          <h2
            id="map-unmapped"
            className={cn(
              KICKER,
              'pb-(--space-1) text-(--color-text-tertiary)',
            )}
          >
            Not imported · {unmapped.length}
          </h2>
          <p className="pb-(--space-2) text-(--color-text-tertiary) [font:var(--font-caption)]">
            No field matched these names. Choose one if a column belongs
            somewhere; otherwise it’s left out.
          </p>
          <ul>
            {unmapped.map((m) => (
              <li key={m.id} className={rowClass}>
                <ColumnFacts mapping={m} rowCount={rowCount} />
                <TargetSelect
                  mapping={m}
                  value={selections[m.id]}
                  onChange={(value) => select(m.id, value)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-labelledby="map-preview"
        className="flex flex-col gap-(--space-3) rounded-(--radius-md) bg-(--color-surface-elevated) p-(--space-4)"
      >
        <h2
          id="map-preview"
          className={cn(KICKER, 'text-(--color-text-tertiary)')}
        >
          What this import brings in
        </h2>
        <p className="text-(--color-text-primary) [font:var(--font-body)]">
          {rowCount !== null ? count(rowCount, 'row') : 'Every row'} ·{' '}
          {count(preview.mappedColumns, 'column')} imported
          {preview.completeness !== null && (
            <>
              {' '}
              ·{' '}
              <span className="tabular-nums">
                {preview.completeness < 1
                  ? Math.min(99, Math.floor(preview.completeness * 100))
                  : 100}
                % of their cells filled
              </span>
            </>
          )}
        </p>
        {preview.warnings.length > 0 && (
          <ul className="flex flex-col gap-(--space-1)">
            {preview.warnings.slice(0, 5).map((w) => (
              <li
                key={w.sourceField}
                className="text-(--color-text-secondary) [font:var(--font-caption)]"
              >
                <span className="text-(--color-high)">
                  {count(w.emptyCount, 'row')}
                </span>{' '}
                {w.emptyCount === 1 ? 'has' : 'have'} an empty{' '}
                <span className="[font:var(--font-mono-caption)]">
                  {w.sourceField}
                </span>
                . They’ll import, and figures that need{' '}
                {withArticle(
                  w.target.charAt(0).toLowerCase() + w.target.slice(1),
                )}{' '}
                will leave them out.
              </li>
            ))}
            {preview.warnings.length > 5 && (
              <li className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                {count(preview.warnings.length - 5, 'more column')} with empty
                cells.
              </li>
            )}
          </ul>
        )}
        {[...duplicates].map(([key, fields]) => (
          <p
            key={key}
            className="text-(--color-high) [font:var(--font-caption)]"
          >
            {fields.join(' and ')} both go to {targetLabel(key)}. Only one value
            per row is kept, so choose one.
          </p>
        ))}
      </section>

      <div className="flex flex-wrap items-center gap-(--space-3) border-t border-(--color-border-subtle) pt-(--space-4)">
        <p
          className={cn(
            'flex-1 [font:var(--font-caption)]',
            unresolved.length > 0
              ? 'text-(--color-high)'
              : 'text-(--color-text-tertiary)',
          )}
        >
          {unresolved.length > 0
            ? `${count(unresolved.length, 'suggestion')} to check`
            : preview.mappedColumns === 0
              ? 'Choose at least one column to import'
              : 'Nothing is imported until you review it.'}
        </p>
        {error && (
          <p
            role="alert"
            className="w-full text-(--color-critical) [font:var(--font-caption)]"
          >
            {error}
          </p>
        )}
        <CancelImportButton dataImportId={dataImportId} />
        <Button
          onClick={handleConfirm}
          disabled={!canImport}
          pending={isSubmitting}
          pendingLabel="Checking the file…"
        >
          Continue to review
        </Button>
      </div>
    </div>
  );
}
