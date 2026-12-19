import Link from 'next/link';

import { SetupProgressBar } from '@/components/overview/SetupChecklist';
import { setupProgress, type SetupStep } from '@/lib/setup-checklist';

/**
 * "Set up OpsLens · 2 of 5" at the foot of the sidebar (UX audit d3), opening
 * the checklist on the Brief. Gone once every step is done or it's hidden.
 */
export function SetupSidebarItem({ steps }: { steps: SetupStep[] }) {
  const { done, total } = setupProgress(steps);
  return (
    <Link
      href="/overview#setup"
      className="mx-(--space-1) mb-(--space-3) flex flex-col gap-(--space-1-5) rounded-(--radius-md) border border-(--color-border-subtle) px-(--space-3) py-(--space-2-5) text-(--color-text-primary) [font:var(--font-label-md)] hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
    >
      Set up OpsLens · {done} of {total}
      <SetupProgressBar steps={steps} />
    </Link>
  );
}
