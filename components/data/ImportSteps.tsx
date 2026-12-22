import { CheckCircle2 } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

// UX audit item 6 (Figma "Data — Importer" 343:2350 / 344:2255): choose a
// file, map its columns, then review exact counts before anything is saved.
const STEPS = ['Choose a file', 'Map columns', 'Review'] as const;

/** Index of the step in progress; STEPS.length once everything is done. */
function currentStep(status: string): number {
  switch (status) {
    case 'New':
    case 'Uploaded':
    case 'Validating':
      return 0;
    case 'MappingPending':
      return 1;
    case 'ReadyToImport':
    case 'Processing':
      return 2;
    case 'Failed':
      return -1;
    default:
      return STEPS.length;
  }
}

/** The import's step line. On the first page there is no import yet: status 'New'. */
export function ImportSteps({
  status,
  failedAt = -1,
}: {
  status: string;
  failedAt?: number;
}) {
  const current = status === 'Failed' ? failedAt : currentStep(status);
  return (
    <ol className="flex flex-wrap items-center gap-x-(--space-4) gap-y-(--space-1)">
      {STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        const failed = status === 'Failed' && index === failedAt;
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'inline-flex items-center gap-(--space-1-5) [font:var(--font-label-md)]',
              failed
                ? 'text-(--color-critical)'
                : active
                  ? 'text-(--color-text-primary)'
                  : done
                    ? 'text-(--color-text-secondary)'
                    : 'text-(--color-text-tertiary)',
            )}
          >
            {done ? (
              <CheckCircle2
                size={16}
                aria-hidden="true"
                className="text-(--color-success)"
              />
            ) : (
              <span
                aria-hidden="true"
                className={cn(
                  'inline-flex size-(--space-4) items-center justify-center rounded-full border tabular-nums! [font:var(--font-figure-caption)]',
                  active || failed
                    ? 'border-current'
                    : 'border-(--color-border-subtle)',
                )}
              >
                {index + 1}
              </span>
            )}
            {label}
            {done && <span className="sr-only"> (done)</span>}
            {failed && <span className="sr-only"> (failed)</span>}
          </li>
        );
      })}
    </ol>
  );
}
