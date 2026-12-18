import Link from 'next/link';

import { ASSISTANT_DATA_TYPES } from '@/lib/assistant';
import { cn } from '@/lib/cn';
import { DATA_TYPES, withArticle } from '@/lib/data-sources';
import type { SourceSummary } from '@/lib/data-sources-data';

type Tone = 'warn' | 'ok' | 'none';

const DOT: Record<Tone, string> = {
  warn: 'bg-(--color-high)',
  ok: 'bg-(--color-success)',
  none: 'bg-(--color-text-tertiary)',
};

const rowsText = (count: number) =>
  `${count.toLocaleString('en-GB')} ${count === 1 ? 'row' : 'rows'}`;

/**
 * One source's line: its rows and how far its data runs, in the Data
 * page's own words (SourceSummary.throughText), so the two pages can't
 * disagree. Amber when a key field is mostly empty or the newest record is
 * older than STALE_AFTER_DAYS (UX audit a1).
 */
export function describeSource(source: SourceSummary): {
  tone: Tone;
  text: string;
} {
  const { status, weakest, totalRows, throughText, stale } = source;
  if (totalRows === 0) return { tone: 'none', text: 'No records yet' };
  const parts = [rowsText(totalRows), throughText].filter(Boolean);
  if (status === 'gap' && weakest) {
    const missing = Math.max(1, Math.round((1 - weakest.share) * 100));
    parts.push(`${missing}% missing ${withArticle(weakest.label)}`);
    return { tone: 'warn', text: parts.join(' · ') };
  }
  return {
    // Stale rather than status: stock can't be marked out of date on the
    // Data page (it isn't imported from files), but an old date is old.
    tone: stale ? 'warn' : 'ok',
    text: parts.join(' · '),
  };
}

/**
 * "What OpsLens can answer from" on the Ask start screen (Figma 351:2998):
 * the data types the assistant's facts are counted from, each with its rows
 * and how far its data runs, and a line when any is out of date, since
 * answers about recent days will then say where the data ends.
 */
export function AnswerCoverage({ sources }: { sources: SourceSummary[] }) {
  const used = new Set<string>(ASSISTANT_DATA_TYPES);
  const rows = ASSISTANT_DATA_TYPES.map((key) =>
    sources.find((s) => s.type.key === key),
  ).filter((s): s is SourceSummary => Boolean(s));
  const unused = DATA_TYPES.filter((t) => !used.has(t.key)).map((t) => t.label);
  const outOfDate = rows.filter((s) => s.stale).length;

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
          const { tone, text } = describeSource(source);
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
                  tone === 'warn'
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
      {outOfDate > 0 && (
        <p className="flex flex-wrap items-center gap-x-(--space-2) border-t border-(--color-border-subtle) pt-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]">
          {outOfDate === 1
            ? '1 source is out of date'
            : `${outOfDate} sources are out of date`}
          , so questions about recent days will be told where the data ends.
          <Link
            href="/data"
            className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
          >
            Upload newer files
          </Link>
        </p>
      )}
    </section>
  );
}
