import { redirect } from 'next/navigation';

import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatFreshness } from '@/lib/freshness';
import {
  countUnreadNotifications,
  listRecentNotifications,
} from '@/lib/notifications';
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

  const [
    organization,
    openIssueCount,
    latestImport,
    notifications,
    unreadNotificationCount,
  ] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, timezone: true, isSample: true },
    }),
    db.issue.count({
      where: { organizationId, status: { notIn: ['Resolved', 'Dismissed'] } },
    }),
    db.dataImport.findFirst({
      where: { organizationId, completedAt: { not: null } },
      orderBy: { completedAt: 'desc' },
      select: { completedAt: true },
    }),
    listRecentNotifications(organizationId),
    countUnreadNotifications(organizationId),
  ]);

  return (
    <DashboardShell
      organizationName={organization?.name ?? 'OpsLens'}
      isSample={organization?.isSample ?? false}
      roleName={session.user.roleName}
      userName={session.user.name ?? session.user.email ?? ''}
      freshness={formatFreshness(
        new Date(),
        latestImport?.completedAt ?? null,
        organization?.timezone ?? 'UTC',
      )}
      openIssueCount={openIssueCount}
      notifications={notifications}
      unreadNotificationCount={unreadNotificationCount}
      timeZone={organization?.timezone ?? 'UTC'}
    >
      {children}
      <Toaster />
    </DashboardShell>
  );
}
