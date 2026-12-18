'use client';

import { usePathname } from 'next/navigation';

import type { Notification } from '@prisma/client';

import { SearchButton } from '@/components/dashboard/CommandPalette';
import {
  FreshnessLine,
  type Freshness,
} from '@/components/dashboard/FreshnessLine';
import { NotificationBell } from '@/components/dashboard/NotificationBell';
import { cn } from '@/lib/cn';

type TopbarProps = {
  freshness: Freshness;
  notifications: Notification[];
  unreadNotificationCount: number;
  timeZone: string;
  className?: string;
};

// Longest prefix wins, so /issues/abc still reads "Issues".
const PAGE_TITLES: [prefix: string, title: string][] = [
  ['/overview', 'Morning Brief'],
  ['/issues', 'Issues'],
  ['/timeline', 'Timeline'],
  ['/assistant', 'Ask'],
  ['/departments', 'Departments'],
  ['/reports', 'Reports'],
  ['/simulator', 'Simulator'],
  ['/data', 'Data'],
  ['/settings', 'Settings'],
];

// The redesign moves the page title out of page content and into this bar
// (Figma App/Topbar), next to how fresh the data is — so every page answers
// "where am I, and how old are these numbers" in the same place. It stays a
// plain line rather than an <h1> until each page drops its own heading in
// its redesign step, so a page never ends up with two top-level headings.
export function Topbar({
  freshness,
  notifications,
  unreadNotificationCount,
  timeZone,
  className,
}: TopbarProps) {
  const pathname = usePathname();
  const title =
    PAGE_TITLES.find(
      ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )?.[1] ?? 'OpsLens';

  return (
    <header
      className={cn(
        'flex h-(--space-16) shrink-0 items-center justify-between gap-(--space-3) border-b border-(--color-border-subtle) bg-(--color-surface-base) px-(--space-8)',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-(--space-0-5)">
        <p className="truncate text-(--color-text-primary) [font:var(--font-h3)]">
          {title}
        </p>
        <FreshnessLine freshness={freshness} />
      </div>
      <div className="flex shrink-0 items-center gap-(--space-3)">
        <SearchButton variant="field" />
        <NotificationBell
          notifications={notifications}
          unreadCount={unreadNotificationCount}
          timeZone={timeZone}
        />
      </div>
    </header>
  );
}
