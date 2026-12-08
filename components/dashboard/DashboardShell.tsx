'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

import type { Notification } from '@prisma/client';

import { Menu, X } from '@/components/ui/icons';
import { NavSidebar } from '@/components/dashboard/NavSidebar';
import { NotificationBell } from '@/components/dashboard/NotificationBell';
import { OrgSwitcher } from '@/components/dashboard/OrgSwitcher';
import { Topbar } from '@/components/dashboard/Topbar';
import { UserMenu } from '@/components/dashboard/UserMenu';

type DashboardShellProps = {
  organizationName: string;
  roleName: string;
  userName: string;
  freshness: string;
  openIssueCount: number;
  notifications: Notification[];
  unreadNotificationCount: number;
  timeZone: string;
  children: React.ReactNode;
};

// Desktop (md and up): the grouped sidebar (Figma App/Sidebar) beside the top
// bar (Figma App/Topbar). Below md the sidebar can't coexist with content, so
// it moves into a slide-out drawer holding the same three parts. The Figma
// mobile designs use a bottom tab bar instead; that waits on the open
// mobile-navigation decision (Timeline, Departments, Reports, Settings and
// Simulator have no tab yet), so the drawer keeps every page reachable for now.
export function DashboardShell({
  organizationName,
  roleName,
  userName,
  freshness,
  openIssueCount,
  notifications,
  unreadNotificationCount,
  timeZone,
  children,
}: DashboardShellProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);

  // Close the drawer on navigation. Adjusting state during render (React's
  // documented "reset state when a prop changes" pattern) instead of in an
  // effect avoids a frame where the new page shows behind the open drawer.
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsDrawerOpen(false);
  }

  useEffect(() => {
    if (!isDrawerOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      // Radix popovers and tooltips inside the drawer handle Escape first and
      // mark it handled, so one press closes only the topmost layer.
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setIsDrawerOpen(false);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  const sidebarContent = (
    <>
      <OrgSwitcher organizationName={organizationName} roleName={roleName} />
      <NavSidebar openIssueCount={openIssueCount} />
      <UserMenu userName={userName} />
    </>
  );

  return (
    // Locked to the viewport: only <main> (and the nav list, if it outgrows a
    // short screen) scrolls, so the sidebar and top bar stay put.
    <div className="flex h-screen flex-col overflow-hidden bg-(--color-surface-base) md:flex-row">
      <div className="grid shrink-0 grid-cols-[auto_1fr_auto] items-center gap-(--space-2) border-b border-(--color-border-subtle) px-(--space-2) py-(--space-2) md:hidden">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setIsDrawerOpen(true)}
          className="flex size-(--space-11) items-center justify-center rounded-(--radius-md) text-(--color-text-primary) hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <p className="truncate text-(--color-text-tertiary) [font:var(--font-caption)]">
          {freshness}
        </p>
        <NotificationBell
          notifications={notifications}
          unreadCount={unreadNotificationCount}
          timeZone={timeZone}
        />
      </div>

      <aside className="hidden w-(--space-60) shrink-0 flex-col gap-(--space-6) border-r border-(--color-border-subtle) px-(--space-4) pt-(--space-5) pb-(--space-4) md:flex">
        {sidebarContent}
      </aside>

      {isDrawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setIsDrawerOpen(false)}
            className="absolute inset-0 bg-(--color-overlay)"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="relative flex h-full w-(--space-72) max-w-[85vw] flex-col gap-(--space-6) bg-(--color-surface-base) px-(--space-4) pt-(--space-2) pb-(--space-4)"
          >
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setIsDrawerOpen(false)}
                className="flex size-(--space-11) items-center justify-center rounded-(--radius-md) text-(--color-text-primary) hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          className="hidden md:flex"
          freshness={freshness}
          notifications={notifications}
          unreadNotificationCount={unreadNotificationCount}
          timeZone={timeZone}
        />
        <main className="flex-1 overflow-y-auto p-(--space-6) md:px-(--space-12) md:py-(--space-8)">
          {children}
        </main>
      </div>
    </div>
  );
}
