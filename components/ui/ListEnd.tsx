import { CircleCheck } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import type { ListEnd as ListEndData } from '@/lib/list-end';

/**
 * Closes a list of issues (UX audit m3): a green check and "All caught up"
 * when nothing waits on a decision, otherwise a plain "That’s all N open
 * issues" with what's still waiting.
 */
export function ListEnd({
  end,
  className,
}: {
  end: ListEndData;
  className?: string;
}) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-(--space-2-5) border-t border-(--color-border-subtle) pt-(--space-4) pb-(--space-2)',
        className,
      )}
    >
      {end.caughtUp && (
        <CircleCheck
          aria-hidden="true"
          className="mt-(--space-0-5) size-(--space-4) shrink-0 text-(--color-success)"
        />
      )}
      <div className="flex flex-col gap-(--space-0-5)">
        <p className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
          {end.title}
        </p>
        {end.body && (
          <p className="text-(--color-text-secondary) [font:var(--font-body)]">
            {end.body}
          </p>
        )}
        {end.meta && (
          <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
            {end.meta}
          </p>
        )}
      </div>
    </div>
  );
}
