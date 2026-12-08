'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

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

  return (
    <nav
      aria-label="Settings"
      className="flex shrink-0 flex-col gap-(--space-0-5) md:w-45"
    >
      {SETTINGS_LINKS.map((link) => {
        const isActive = pathname === link.href;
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
  );
}
