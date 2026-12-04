import Link from 'next/link';

import { ASSISTANT_DATA_TYPES } from '@/lib/assistant';
import { cn } from '@/lib/cn';
import { DATA_TYPES, withArticle } from '@/lib/data-sources';
import type { SourceSummary } from '@/lib/data-sources-data';

type Tone = 'gap' | 'ok' | 'none';

const DOT: Record<Tone, string> = {
  gap: 'bg-(--color-high)',
  ok: 'bg-(--color-success)',
  none: 'bg-(--color-text-tertiary)',
};

function describe(
  source: SourceSummary,
  fileTime: string | null,
): { tone: Tone; text: string } {
  const { status, weakest, latestFile, totalRows } = source;
  const when = latestFile && fileTime ? fileTime : null;
  if (status === 'gap' && weakest) {
    const missing = Math.max(1, Math.round((1 - weakest.share) * 100));
    return {
      tone: 'gap',
      text: `${when ? `${when} · ` : ''}${missing}% missing ${withArticle(weakest.label)}`,
    };
  }
  if (totalRows === 0) return { tone: 'none', text: 'No records yet' };
  return { tone: 'ok', text: when ?? 'No file on record' };
}

/**
 * "What OpsLens can answer from" on the Ask start screen: the data types
 * the assistant's facts are counted from, each with its latest file and
 * any completeness gap (the same numbers as Your data).
 */
export function AnswerCoverage({
  sources,
  fileTimes,
}: {
  sources: SourceSummary[];
  /** latestFile.id → "Today 06:46", in the organization's time zone. */
  fileTimes: Map<string, string>;
}) {
  const used = new Set<string>(ASSISTANT_DATA_TYPES);
  const rows = ASSISTANT_DATA_TYPES.map((key) =>
    sources.find((s) => s.type.key === key),
  ).filter((s): s is SourceSummary => Boolean(s));
  const unused = DATA_TYPES.filter((t) => !used.has(t.key)).map((t) => t.label);

  return (
    <section
      aria-labelledby="answer-coverage"
      className="rounded-(--radius-lg) border border-(--color-border-subtle) px-(--space-4) py-(--space-3)"
    >
      <div className="flex items-center gap-(--space-2) pb-(--space-2)">
        <h2
          id="answer-coverage"
          className="flex-1 text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]"
        >
          What OpsLens can answer from
        </h2>
        <Link
          href="/data"
          className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
        >
          Manage data
        </Link>
      </div>
      <ul>
        {rows.map((source) => {
          const { tone, text } = describe(
            source,
            source.latestFile
              ? (fileTimes.get(source.latestFile.id) ?? null)
              : null,
          );
          return (
            <li
              key={source.type.key}
              className="flex flex-wrap items-center gap-x-(--space-3) border-t border-(--color-border-subtle) py-(--space-2)"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-(--space-2) shrink-0 rounded-full',
                  DOT[tone],
                )}
              />
              <span className="flex-1 text-(--color-text-primary) [font:var(--font-body)]">
                <span className="font-medium">{source.type.label}</span>
              </span>
              <span
                className={cn(
                  '[font:var(--font-caption)]',
                  tone === 'gap'
                    ? 'text-(--color-high)'
                    : 'text-(--color-text-secondary)',
                )}
              >
                {text}
              </span>
            </li>
          );
        })}
        {unused.length > 0 && (
          <li className="flex flex-wrap items-center gap-x-(--space-3) border-t border-(--color-border-subtle) py-(--space-2)">
            <span
              aria-hidden="true"
              className={cn('size-(--space-2) shrink-0 rounded-full', DOT.none)}
            />
            <span className="flex-1 text-(--color-text-primary) [font:var(--font-body)]">
              {unused.join(', ')}
            </span>
            <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
              Not used for answers yet
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
