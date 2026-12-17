'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ArrowLeft } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

// Settings sub-nav (Figma Settings, 310:1828). Notifications is left out
// until notification preferences exist (deferred with email delivery), and
// "Data & mapping" goes to the Data area rather than duplicating it.
export const SETTINGS_LINKS = [
  { label: 'Workspace', href: '/settings/workspace' },
  { label: 'Members', href: '/settings/members' },
  { label: 'Data & mapping', href: '/data' },
  { label: 'Usage', href: '/settings/usage' },
  { label: 'Audit log', href: '/settings/audit-log' },
] as const;

export function SettingsNav() {
  const pathname = usePathname();
  // /settings shows Workspace on desktop (and the section list on phones).
  const current = pathname === '/settings' ? '/settings/workspace' : pathname;

  return (
    <>
      {/* Phones (Figma 313:562): /settings is the section list, so a
          section page links back to it instead of repeating the sub-nav. */}
      {pathname !== '/settings' && (
        <Link
          href="/settings"
          className="-ml-(--space-1) flex min-h-(--space-11) items-center gap-(--space-2) self-start rounded-(--radius-md) pr-(--space-2) text-(--color-text-secondary) [font:var(--font-label-md)] hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none md:hidden"
        >
          <ArrowLeft size={20} aria-hidden="true" />
          Settings
        </Link>
      )}
      <nav
        aria-label="Settings"
        className="hidden shrink-0 flex-col gap-(--space-0-5) md:flex md:w-45"
      >
        {SETTINGS_LINKS.map((link) => {
          const isActive = current === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex min-h-(--space-9) items-center rounded-(--radius-md) py-(--space-2) pl-(--space-3) transition-colors duration-150 [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none motion-reduce:transition-none',
                isActive
                  ? 'bg-(--color-surface-elevated) text-(--color-text-primary)'
                  : 'text-(--color-text-secondary) hover:bg-(--color-surface-elevated) hover:text-(--color-text-primary)',
              )}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
