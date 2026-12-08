import { InviteDialog } from '@/components/settings/InviteDialog';
import { MemberTable } from '@/components/settings/MemberTable';
import { PendingInvites } from '@/components/settings/PendingInvites';
import { SettingsHeader } from '@/components/settings/SettingsHeader';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  ROLE_ORDER,
  ROLE_SUMMARY,
  USER_STATUS,
  assignableRoles,
  canManageMember,
  isAdmin,
} from '@/lib/settings';

// Members (Figma 310:2098): who's in the workspace, their roles, open
// invite links, and what each role can do.
export default async function MembersSettingsPage() {
  const session = await getSession();
  const { organizationId, id: actorId, roleName } = session!.user;
  const now = new Date();

  const [users, invitations] = await Promise.all([
    db.user.findMany({
      where: { organizationId, status: USER_STATUS.active },
      select: {
        id: true,
        name: true,
        email: true,
        role: { select: { name: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    isAdmin(roleName)
      ? db.invitation.findMany({
          where: {
            organizationId,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          select: { id: true, email: true, roleName: true, expiresAt: true },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
  ]);

  const members = users
    .map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.name,
      isYou: user.id === actorId,
      canManage: canManageMember(
        { id: actorId, role: roleName },
        { id: user.id, role: user.role.name },
      ),
    }))
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  const roles = assignableRoles(roleName);

  return (
    <>
      <SettingsHeader
        title="Members"
        subtitle={`${members.length} ${members.length === 1 ? 'member' : 'members'} in this workspace.`}
      >
        {isAdmin(roleName) && <InviteDialog roles={roles} />}
      </SettingsHeader>

      <MemberTable members={members} roles={roles} />

      {invitations.length > 0 && (
        <PendingInvites
          invitations={invitations.map((invite) => ({
            id: invite.id,
            email: invite.email,
            role: invite.roleName,
            expires: new Intl.DateTimeFormat('en-GB', {
              day: 'numeric',
              month: 'short',
            }).format(invite.expiresAt),
          }))}
        />
      )}

      <section
        aria-labelledby="roles-heading"
        className="flex flex-col gap-(--space-3) rounded-(--radius-lg) border border-(--color-border-subtle) p-(--space-5)"
      >
        <h2
          id="roles-heading"
          className="text-(--color-text-primary) [font:var(--font-h3)]"
        >
          Roles
        </h2>
        <dl className="flex flex-col gap-(--space-2)">
          {ROLE_ORDER.map((role) => (
            <div
              key={role}
              className="flex flex-col gap-(--space-0-5) sm:flex-row sm:gap-(--space-4)"
            >
              <dt className="text-(--color-text-primary) [font:var(--font-label-md)] sm:w-24 sm:shrink-0">
                {role}
              </dt>
              <dd className="text-(--color-text-secondary) [font:var(--font-body)]">
                {ROLE_SUMMARY[role]}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
