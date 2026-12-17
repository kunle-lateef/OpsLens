import { DemoTag } from '@/components/dashboard/SampleData';
import { cn } from '@/lib/cn';

type OrgSwitcherProps = {
  organizationName: string;
  roleName: string;
  isSample?: boolean;
  className?: string;
};

// The workspace row at the top of the sidebar (Figma App/Sidebar "Org
// switcher"). Named OrgSwitcher to match architecture.md's directory layout,
// but there is nothing to switch to yet: User.organizationId is a single FK,
// so one user belongs to exactly one organization. The Figma design draws a
// chevron here; it's left out on purpose so the row doesn't promise a menu
// that doesn't exist. Add it back only when multi-org membership is built.
export function OrgSwitcher({
  organizationName,
  roleName,
  isSample = false,
  className,
}: OrgSwitcherProps) {
  const initial = organizationName.trim().charAt(0).toUpperCase() || 'O';

  return (
    <div
      className={cn(
        'flex items-center gap-(--space-2-5) px-(--space-2) py-(--space-1-5)',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-(--space-7) shrink-0 items-center justify-center rounded-(--radius-sm) bg-(--color-brand-solid) text-white [font:var(--font-label-md)]"
      >
        {initial}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span
          title={organizationName}
          className="truncate text-(--color-text-primary) [font:var(--font-label-md)]"
        >
          {organizationName}
        </span>
        <span className="flex min-w-0 items-center gap-(--space-1-5)">
          <span className="truncate text-(--color-text-tertiary) [font:var(--font-caption)]">
            {roleName}
          </span>
          {isSample && <DemoTag />}
        </span>
      </div>
    </div>
  );
}
