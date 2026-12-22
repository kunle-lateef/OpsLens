import type { ConfidenceLevel, IssueStatus } from '@prisma/client';
import Link from 'next/link';

import { ConfidenceTag } from '@/components/ui/ConfidenceTag';
import { cn } from '@/lib/cn';
import { ISSUE_STATUS_LABEL } from '@/lib/issues-feed';
import type { MemoItem, StoredMemo } from '@/lib/reports';

export type CitedIssue = {
  id: string;
  title: string;
  status: IssueStatus;
  confidence: ConfidenceLevel;
};

const LINK =
  'shrink-0 rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

const DOT = {
  wrong: 'bg-(--color-critical)',
  watch: 'bg-(--color-high)',
  well: 'bg-(--color-success)',
} as const;

function IssueLink({ issue }: { issue: CitedIssue | undefined }) {
  if (!issue) return null;
  return (
    <Link
      href={`/issues/${issue.id}`}
      aria-label={`Open issue: ${issue.title}`}
      className={LINK}
    >
      Open issue
    </Link>
  );
}

function ItemSection({
  title,
  note,
  items,
  tone,
  issues,
  showConfidence,
}: {
  title: string;
  note?: string;
  items: MemoItem[];
  tone: keyof typeof DOT;
  issues: Map<string, CitedIssue>;
  showConfidence?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-(--space-2)">
      <div className="flex flex-wrap items-baseline gap-x-(--space-3)">
        <h2 className="text-(--color-text-primary) [font:var(--font-h2)]">
          {title}
        </h2>
        {note && (
          <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            {note}
          </span>
        )}
      </div>
      <ul className="flex flex-col">
        {items.map((item, index) => {
          const issue = item.issueId ? issues.get(item.issueId) : undefined;
          return (
            <li
              key={index}
              className="flex flex-col gap-(--space-1) py-(--space-2-5) md:flex-row md:items-baseline md:gap-(--space-4)"
            >
              <span className="flex flex-1 items-baseline gap-(--space-3)">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-(--space-1-5) shrink-0 -translate-y-px rounded-full',
                    DOT[tone],
                  )}
                />
                <span className="text-(--color-text-primary) [font:var(--font-body)]">
                  {item.text}
                </span>
              </span>
              <span className="flex items-baseline gap-(--space-3) pl-[calc(var(--space-1-5)+var(--space-3))] md:pl-0">
                {showConfidence && issue && (
                  <ConfidenceTag confidence={issue.confidence} variant="text" />
                )}
                <IssueLink issue={issue} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * A weekly report in memo form (Figma 71:3123): the headline and summary,
 * then what went wrong, what's worth watching and what went well — each
 * line linked to its issue — then estimates and recommendations for next
 * week. The model wrote the words; every confidence shown is the cited
 * issue's recorded confidence, and decisions happen on the issue.
 */
export function ReportMemo({
  memo,
  issues,
  kicker,
  period,
  className,
}: {
  memo: StoredMemo;
  issues: Map<string, CitedIssue>;
  /** "16–22 NOV · WRITTEN MON 23 NOV, 06:00" */
  kicker: string;
  /** "16–22 Nov" */
  period: string;
  className?: string;
}) {
  const sectionRule = 'border-t border-(--color-border-subtle) pt-(--space-8)';

  return (
    <article className={cn('flex flex-col gap-(--space-8)', className)}>
      <header className="flex flex-col gap-(--space-3)">
        <p className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
          {kicker}
        </p>
        <h1 className="text-balance text-(--color-text-primary) [font:var(--font-h1)] xl:[font:var(--font-display)]">
          {memo.headline}
        </h1>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          {memo.summary}
        </p>
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          Drafted by OpsLens from your imports for {period}. Check anything
          important against its issue.
        </p>
      </header>

      <div className="flex flex-col gap-(--space-6)">
        <ItemSection
          title="What went wrong"
          items={memo.wentWrong}
          tone="wrong"
          issues={issues}
        />
        <ItemSection
          title="Worth watching"
          note="Not yet confirmed"
          items={memo.worthWatching}
          tone="watch"
          issues={issues}
          showConfidence
        />
        <ItemSection
          title="What went well"
          items={memo.wentWell}
          tone="well"
          issues={issues}
        />
      </div>

      {memo.estimates.length > 0 && (
        <section className={cn('flex flex-col gap-(--space-2)', sectionRule)}>
          <div className="flex flex-wrap items-baseline gap-x-(--space-3)">
            <h2 className="text-(--color-text-primary) [font:var(--font-h2)]">
              Estimates for next week
            </h2>
            <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
              Drafted by OpsLens · not certain
            </span>
          </div>
          <ul>
            {memo.estimates.map((estimate, index) => {
              const issue = issues.get(estimate.issueId);
              return (
                <li
                  key={index}
                  className="flex flex-col gap-(--space-1) border-t border-(--color-border-subtle) py-(--space-3) md:flex-row md:items-baseline md:gap-(--space-4)"
                >
                  <span className="flex-1 text-(--color-text-primary) [font:var(--font-body)]">
                    {estimate.text}
                  </span>
                  <span className="flex items-baseline gap-(--space-3)">
                    {issue && (
                      <ConfidenceTag
                        confidence={issue.confidence}
                        variant="text"
                      />
                    )}
                    <IssueLink issue={issue} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {memo.recommendations.length > 0 && (
        <section className="flex flex-col gap-(--space-2)">
          <h2 className="text-(--color-text-primary) [font:var(--font-h2)]">
            Recommendations for next week
          </h2>
          <ol>
            {memo.recommendations.map((rec, index) => {
              const issue = rec.issueId ? issues.get(rec.issueId) : undefined;
              return (
                <li
                  key={index}
                  className="flex gap-(--space-3) border-t border-(--color-border-subtle) py-(--space-4)"
                >
                  <span
                    aria-hidden="true"
                    className="w-(--space-4) shrink-0 text-(--color-text-tertiary) tabular-nums! [font:var(--font-figure-caption)]"
                  >
                    {index + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-(--space-2) md:flex-row md:items-center md:gap-(--space-4)">
                    <span className="flex flex-1 flex-col gap-(--space-0-5)">
                      <span className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
                        {rec.title}
                      </span>
                      <span className="text-(--color-text-secondary) [font:var(--font-caption)]">
                        {rec.reason}
                      </span>
                    </span>
                    {issue ? (
                      <span className="flex items-baseline gap-(--space-3)">
                        <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                          {ISSUE_STATUS_LABEL[issue.status]}
                        </span>
                        <Link
                          href={`/issues/${issue.id}`}
                          aria-label={`Decide in the issue: ${issue.title}`}
                          className={LINK}
                        >
                          Decide in the issue →
                        </Link>
                      </span>
                    ) : (
                      <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                        Not tied to an issue
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            Decisions are made on the issue, so the report and the issue always
            agree.
          </p>
        </section>
      )}
    </article>
  );
}
