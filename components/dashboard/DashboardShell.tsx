'use client';

import type { Notification } from '@prisma/client';

import {
  CommandPalette,
  SearchButton,
} from '@/components/dashboard/CommandPalette';
import {
  FreshnessLine,
  type Freshness,
} from '@/components/dashboard/FreshnessLine';
import { MobileTabBar } from '@/components/dashboard/MobileTabBar';
import { NavSidebar } from '@/components/dashboard/NavSidebar';
import { SetupSidebarItem } from '@/components/dashboard/SetupSidebarItem';
import type { SetupStep } from '@/lib/setup-checklist';
import { NotificationBell } from '@/components/dashboard/NotificationBell';
import { OrgSwitcher } from '@/components/dashboard/OrgSwitcher';
import { SampleDataBanner } from '@/components/dashboard/SampleData';
import { Topbar } from '@/components/dashboard/Topbar';
import { UserMenu } from '@/components/dashboard/UserMenu';

type DashboardShellProps = {
  organizationId: string;
  organizationName: string;
  /** A made-up demo workspace: shows the sample-data band and Demo tag. */
  isSample: boolean;
  roleName: string;
  userName: string;
  freshness: Freshness;
  openIssueCount: number;
  notifications: Notification[];
  unreadNotificationCount: number;
  timeZone: string;
  /** Search's actions, worked out from the role on the server. */
  searchActions: { canUpload: boolean; canInvite: boolean };
  /** The setup checklist while it's showing (UX audit d3); else null. */
  setup: SetupStep[] | null;
  children: React.ReactNode;
};

// Desktop (md and up): the grouped sidebar (Figma App/Sidebar) beside the top
// bar (Figma App/Topbar). Below md the sidebar gives way to a slim top bar
// (data freshness and notifications) and the bottom tab bar (Figma Mobile):
// Brief, Issues, Ask and More, which lists every other page.
export function DashboardShell({
  organizationId,
  organizationName,
  isSample,
  roleName,
  userName,
  freshness,
  openIssueCount,
  notifications,
  unreadNotificationCount,
  timeZone,
  searchActions,
  setup,
  children,
}: DashboardShellProps) {
  const sidebarContent = (
    <>
      <OrgSwitcher
        organizationName={organizationName}
        roleName={roleName}
        isSample={isSample}
      />
      <NavSidebar openIssueCount={openIssueCount} />
      {setup && <SetupSidebarItem steps={setup} />}
      <UserMenu userName={userName} />
    </>
  );

  return (
    // Locked to the viewport: only <main> (and the nav list, if it outgrows a
    // short screen) scrolls, so the sidebar and top bar stay put.
    <div className="flex h-screen flex-col overflow-hidden bg-(--color-surface-base) md:flex-row">
      <div className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-(--space-2) border-b border-(--color-border-subtle) py-(--space-2) pr-(--space-2) pl-(--space-4) md:hidden">
        <FreshnessLine freshness={freshness} />
        <div className="flex items-center">
          <SearchButton variant="icon" />
          <NotificationBell
            notifications={notifications}
            unreadCount={unreadNotificationCount}
            timeZone={timeZone}
          />
        </div>
      </div>

      <CommandPalette
        organizationId={organizationId}
        canUpload={searchActions.canUpload}
        canInvite={searchActions.canInvite}
      />

      <aside className="hidden w-(--space-60) shrink-0 flex-col gap-(--space-6) border-r border-(--color-border-subtle) px-(--space-4) pt-(--space-5) pb-(--space-4) md:flex">
        {sidebarContent}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {isSample && <SampleDataBanner />}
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

      <MobileTabBar
        className="md:hidden"
        organizationName={organizationName}
        isSample={isSample}
        roleName={roleName}
        userName={userName}
      />
    </div>
  );
}
