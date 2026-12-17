'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { signOut } from 'next-auth/react';

import { NAV_ITEMS, type NavItem } from '@/components/dashboard/NavSidebar';
import { DemoTag } from '@/components/dashboard/SampleData';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import {
  AlertCircle,
  DashboardSquare,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  X,
  type AppIcon,
} from '@/components/ui/icons';
import { cn } from '@/lib/cn';

// Phones (below md): a bottom tab bar (Figma Mobile, 215:400) with the
// design's three tabs — Brief, Issues, Ask — plus More (developer-approved),
// a sheet listing every other page and the account controls, so nothing is
// unreachable. The bar shows on every page; More is lit on the pages it lists.
export const TABS: { label: string; href: string; icon: AppIcon }[] = [
  { label: 'Brief', href: '/overview', icon: DashboardSquare },
  { label: 'Issues', href: '/issues', icon: AlertCircle },
  { label: 'Ask', href: '/assistant', icon: MessageSquare },
];

export function isOnPage(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Pages reached through More: every sidebar page without its own tab. */
export const MORE_ITEMS: NavItem[] = NAV_ITEMS.filter(
  (item) => !TABS.some((tab) => tab.href === item.href),
);

const TAB_CLASSES =
  'flex min-h-(--space-11) flex-1 flex-col items-center justify-center gap-(--space-1) rounded-(--radius-md) [font:var(--font-caption)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

const SHEET_ROW_CLASSES =
  'flex min-h-(--space-11) w-full items-center gap-(--space-3) rounded-(--radius-md) px-(--space-3) text-left [font:var(--font-label-md)] focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

export function MobileTabBar({
  organizationName,
  isSample = false,
  roleName,
  userName,
  className,
}: {
  organizationName: string;
  isSample?: boolean;
  roleName: string;
  userName: string;
  className?: string;
}) {
  const pathname = usePathname();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  // Close the sheet when a link in it navigates (same pattern as the drawer
  // this replaces: adjust state during render rather than in an effect).
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsMoreOpen(false);
  }
  const isMoreActive = MORE_ITEMS.some((item) => isOnPage(pathname, item.href));

  return (
    <nav
      aria-label="Primary"
      className={cn(
        'flex shrink-0 items-center border-t border-(--color-border-subtle) bg-(--color-surface-base) px-(--space-2) pt-(--space-1-5) pb-[calc(var(--space-1-5)+env(safe-area-inset-bottom))]',
        className,
      )}
    >
      {TABS.map((tab) => {
        const isActive = isOnPage(pathname, tab.href);
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              TAB_CLASSES,
              isActive
                ? 'text-(--color-text-primary)'
                : 'text-(--color-text-tertiary)',
            )}
          >
            <Icon size={22} aria-hidden="true" />
            {tab.label}
          </Link>
        );
      })}

      <DialogPrimitive.Root open={isMoreOpen} onOpenChange={setIsMoreOpen}>
        <DialogPrimitive.Trigger
          className={cn(
            TAB_CLASSES,
            isMoreActive || isMoreOpen
              ? 'text-(--color-text-primary)'
              : 'text-(--color-text-tertiary)',
          )}
        >
          <MoreHorizontal size={22} aria-hidden="true" />
          More
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-(--color-overlay) opacity-0 transition-opacity duration-150 ease-out data-[state=open]:opacity-100 motion-reduce:transition-none" />
          <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] translate-y-4 flex-col gap-(--space-2) overflow-y-auto rounded-t-(--radius-lg) border-t border-(--color-border-strong) bg-(--color-surface-elevated) px-(--space-3) pt-(--space-3) pb-[calc(var(--space-4)+env(safe-area-inset-bottom))] opacity-0 shadow-lg transition-[opacity,transform] duration-150 ease-out focus-visible:outline-none data-[state=open]:translate-y-0 data-[state=open]:opacity-100 motion-reduce:transition-none">
            <div className="flex items-start gap-(--space-2) px-(--space-3)">
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex min-w-0 items-center gap-(--space-2)">
                  <DialogPrimitive.Title className="truncate text-(--color-text-primary) [font:var(--font-h3)]">
                    {organizationName}
                  </DialogPrimitive.Title>
                  {isSample && <DemoTag />}
                </div>
                <DialogPrimitive.Description className="text-(--color-text-tertiary) [font:var(--font-caption)]">
                  {userName} · {roleName}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close
                aria-label="Close"
                className="-mt-(--space-1) flex size-(--space-11) shrink-0 items-center justify-center rounded-(--radius-md) text-(--color-text-secondary) hover:text-(--color-text-primary) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
              >
                <X size={20} aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>

            <ul className="flex flex-col">
              {MORE_ITEMS.map((item) => {
                const isActive = isOnPage(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        SHEET_ROW_CLASSES,
                        isActive
                          ? 'bg-(--color-brand-tint-medium) text-(--color-text-primary)'
                          : 'text-(--color-text-primary) hover:bg-(--color-surface-base)',
                      )}
                    >
                      <Icon
                        size={20}
                        aria-hidden="true"
                        className={
                          isActive
                            ? 'text-(--color-brand-accent)'
                            : 'text-(--color-text-tertiary)'
                        }
                      />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-col border-t border-(--color-border-subtle) pt-(--space-2)">
              <ThemeToggle variant="menu" />
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/' })}
                className="flex min-h-(--space-10) items-center gap-(--space-2-5) rounded-(--radius-sm) px-(--space-2-5) text-left text-(--color-text-primary) [font:var(--font-label-md)] hover:bg-(--color-surface-base) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
              >
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </nav>
  );
}
