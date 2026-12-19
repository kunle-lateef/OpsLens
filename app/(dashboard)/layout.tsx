import { redirect } from 'next/navigation';

import { RoleName } from '@prisma/client';

import { getSession } from '@/lib/auth';
import { hasMinimumRole } from '@/lib/authz';
import { isAdmin } from '@/lib/settings';
import { db } from '@/lib/db';
import { DATA_TYPES } from '@/lib/data-sources';
import { freshnessLine, newestDataThrough } from '@/lib/data-through';
import { getDataThroughByType, getLastImportAt } from '@/lib/data-through-data';
import { formatToday } from '@/lib/freshness';
import {
  countUnreadNotifications,
  listRecentNotifications,
} from '@/lib/notifications';
import { getSetupChecklist } from '@/lib/setup-checklist-data';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { Toaster } from '@/components/ui/Toaster';

// Server-rendered shell per architecture.md's Rendering Rules — the session,
// organization and the sidebar's counts are fetched here, once, and passed
// down; child pages never need their own "is there a session at all" check
// (middleware guarantees that), only their own organizationId-scoped queries
// per security.md's Multi-Tenant Isolation.
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session?.user) {
    redirect('/login');
  }
  const { organizationId } = session.user;

  const now = new Date();
  const searchActions = {
    canUpload: hasMinimumRole(session.user.roleName, RoleName.Analyst),
    canInvite: isAdmin(session.user.roleName),
  };
  const [
    organization,
    openIssueCount,
    dataThroughByType,
    lastImportAt,
    notifications,
    unreadNotificationCount,
    setupChecklist,
  ] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, timezone: true, isSample: true },
    }),
    db.issue.count({
      where: { organizationId, status: { notIn: ['Resolved', 'Dismissed'] } },
    }),
    getDataThroughByType(organizationId, now),
    getLastImportAt(organizationId),
    listRecentNotifications(organizationId),
    countUnreadNotifications(organizationId),
    getSetupChecklist(
      organizationId,
      searchActions.canUpload,
      searchActions.canInvite,
    ),
  ]);

  // A sample workspace never gets the setup checklist (UX audit d3).
  const setup = organization?.isSample ? null : setupChecklist;

  const timeZone = organization?.timezone ?? 'UTC';
  const through = newestDataThrough(dataThroughByType);

  return (
    <DashboardShell
      organizationId={session.user.organizationId}
      searchActions={searchActions}
      setup={setup}
      organizationName={organization?.name ?? 'OpsLens'}
      isSample={organization?.isSample ?? false}
      roleName={session.user.roleName}
      userName={session.user.name ?? session.user.email ?? ''}
      freshness={{
        today: formatToday(now, timeZone),
        line: freshnessLine({
          now,
          through,
          lastImportAt,
          timeZone,
          sourceNoun: through
            ? (DATA_TYPES.find((type) => type.key === through.source)
                ?.nounOne ?? null)
            : null,
          // A sample workspace already has the sample-data band; it shows
          // the date without a second amber warning.
          warnWhenStale: !organization?.isSample,
        }),
      }}
      openIssueCount={openIssueCount}
      notifications={notifications}
      unreadNotificationCount={unreadNotificationCount}
      timeZone={timeZone}
    >
      {children}
      <Toaster />
    </DashboardShell>
  );
}
