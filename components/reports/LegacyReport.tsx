import { cn } from '@/lib/cn';
import type { LegacyReport as LegacyContent } from '@/lib/reports';

const SECTIONS: {
  key: keyof LegacyContent;
  label: string;
  estimate: boolean;
}[] = [
  { key: 'biggestWins', label: 'What went well', estimate: false },
  { key: 'biggestRisks', label: 'What went wrong', estimate: false },
  { key: 'anomalies', label: 'Unusual this week', estimate: false },
  { key: 'predictedRisks', label: 'Risks ahead', estimate: true },
  {
    key: 'recommendedPriorities',
    label: 'Suggested priorities',
    estimate: true,
  },
];

/**
 * Reports written before the memo format: plain lists with no issue links.
 * Kept readable rather than hidden; the estimate sections stay labelled as
 * drafted by OpsLens so they can't be read as fact.
 */
export function LegacyReport({
  content,
  kicker,
  className,
}: {
  content: LegacyContent;
  kicker: string;
  className?: string;
}) {
  return (
    <article className={cn('flex flex-col gap-(--space-6)', className)}>
      <header className="flex flex-col gap-(--space-2)">
        <p className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-caption)]">
          {kicker}
        </p>
        <h1 className="text-(--color-text-primary) [font:var(--font-h1)]">
          Weekly report
        </h1>
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          Written in an earlier format, so its lines don’t link to issues.
        </p>
      </header>
      {SECTIONS.map((section) => {
        const items = content[section.key];
        if (items.length === 0) return null;
        return (
          <section key={section.key} className="flex flex-col gap-(--space-2)">
            <div className="flex flex-wrap items-baseline gap-x-(--space-3)">
              <h2 className="text-(--color-text-primary) [font:var(--font-h2)]">
                {section.label}
              </h2>
              {section.estimate && (
                <span className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                  Drafted by OpsLens · not certain
                </span>
              )}
            </div>
            <ul className="flex list-disc flex-col gap-(--space-1) pl-(--space-5)">
              {items.map((item, index) => (
                <li
                  key={index}
                  className="text-(--color-text-primary) [font:var(--font-body)]"
                >
                  {item}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </article>
  );
}
