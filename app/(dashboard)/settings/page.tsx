import { SettingsIndex } from '@/components/settings/SettingsIndex';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { USER_STATUS } from '@/lib/settings';
import { usageFor } from '@/lib/usage';

import WorkspaceSettingsPage from './workspace/page';

// Phones: the section list (Figma 313:562). From md up the sub-nav is
// beside the content, so /settings shows Workspace, as before.
export default async function SettingsPage() {
  const session = await getSession();
  const { organizationId, name, email, roleName } = session!.user;

  const [organization, memberCount] = await Promise.all([
    db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        name: true,
        timezone: true,
        usageCount: true,
        usageQuota: true,
        billingCycleStart: true,
      },
    }),
    db.user.count({ where: { organizationId, status: USER_STATUS.active } }),
  ]);
  const usage = usageFor(organization, new Date());

  return (
    <>
      <div className="md:hidden">
        <SettingsIndex
          signedInAs={`${name ?? email} · ${roleName}`}
          sections={[
            {
              label: 'Workspace',
              href: '/settings/workspace',
              summary: `${organization.name} · ${organization.timezone.replaceAll('_', ' ')}`,
            },
            {
              label: 'Members',
              href: '/settings/members',
              summary: `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`,
            },
            {
              label: 'Usage',
              href: '/settings/usage',
              summary: `${usage.used} of ${usage.quota} imports this cycle`,
            },
            {
              label: 'Data & mapping',
              href: '/data',
              summary: 'Your files, gaps and column mapping',
            },
            {
              label: 'Audit log',
              href: '/settings/audit-log',
              summary: 'Decisions and changes, with who and when',
            },
          ]}
        />
      </div>
      <div className="hidden md:contents">
        <WorkspaceSettingsPage />
      </div>
    </>
  );
}
