import Link from 'next/link';

import { cn } from '@/lib/cn';
import type { FreshnessLine as FreshnessLineData } from '@/lib/data-through';

export type Freshness = { today: string; line: FreshnessLineData };

/**
 * "Thu 17 Dec · Data through Sun 13 Sept, 95 days old" — today's date, then
 * how current the records are (lib/data-through.ts). The data part links to
 * Data, where each kind of record shows its own date; its title names the
 * record the date came from and the last import. Amber, with a dot, once
 * the data is out of date — never colour alone.
 */
export function FreshnessLine({
  freshness,
  className,
}: {
  freshness: Freshness;
  className?: string;
}) {
  const { today, line } = freshness;
  return (
    <p
      className={cn(
        'truncate text-(--color-text-tertiary) [font:var(--font-caption)]',
        className,
      )}
    >
      {today} ·{' '}
      <Link
        href="/data"
        title={line.detail}
        className={cn(
          'rounded-(--radius-sm) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none',
          line.stale && 'text-(--color-high)',
        )}
      >
        {line.stale && (
          <span
            aria-hidden="true"
            className="mr-(--space-1) inline-block size-(--space-1-5) rounded-(--radius-full) bg-(--color-high) align-middle"
          />
        )}
        {line.text}
        <span className="sr-only">. {line.detail}</span>
      </Link>
    </p>
  );
}
