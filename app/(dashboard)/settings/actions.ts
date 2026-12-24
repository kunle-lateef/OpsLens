'use server';

import { revalidatePath } from 'next/cache';

import { requireSession } from '@/lib/authz';
import { db } from '@/lib/db';
import { createInvitation } from '@/lib/invitations';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { err, ok, type ActionResult } from '@/lib/result';
import { USER_STATUS, canManageMember, isAdmin } from '@/lib/settings';
import {
  changeMemberRoleSchema,
  createInvitationSchema,
  removeMemberSchema,
  revokeInvitationSchema,
  updateWorkspaceSchema,
} from '@/lib/validators/settings';

// Settings writes. Every one is Owner/Admin only, scoped to the session's
// organization in the query itself, and recorded in the audit log in the
// same transaction as the change.

const NOT_ADMIN = 'Only the Owner and Admins can change this.';

export async function updateWorkspace(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();
  const { organizationId, id: userId, roleName } = session.user;
  if (!isAdmin(roleName)) return err('FORBIDDEN', NOT_ADMIN);

  const parsed = updateWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please check the workspace details.');
  }

  try {
    await db.$transaction(async (tx) => {
      const before = await tx.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: {
          name: true,
          industry: true,
          timezone: true,
          weeklyReportEnabled: true,
        },
      });
      await tx.organization.update({
        where: { id: organizationId },
        data: parsed.data,
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          userId,
          action: 'workspace.updated',
          entityType: 'Organization',
          entityId: organizationId,
          previousValue: before,
          newValue: parsed.data,
        },
      });
    });
  } catch (error) {
    logger.error('settings.workspace_update_failed', {
      organizationId,
      error: String(error),
    });
    return err('UPDATE_FAILED', 'We couldn’t save the workspace. Try again.');
  }

  revalidatePath('/', 'layout');
  return ok(null);
}

/** The member being acted on, if the actor may manage them. */
async function manageableMember(
  session: Awaited<ReturnType<typeof requireSession>>,
  userId: string,
) {
  const target = await db.user.findFirst({
    where: {
      id: userId,
      organizationId: session.user.organizationId,
      status: USER_STATUS.active,
    },
    select: { id: true, name: true, role: { select: { name: true } } },
  });
  if (!target) return null;
  return canManageMember(
    { id: session.user.id, role: session.user.roleName },
    { id: target.id, role: target.role.name },
  )
    ? target
    : null;
}

export async function changeMemberRole(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();
  const { organizationId, id: actorId } = session.user;
  if (!isAdmin(session.user.roleName)) return err('FORBIDDEN', NOT_ADMIN);

  const parsed = changeMemberRoleSchema.safeParse(input);
  if (!parsed.success) return err('INVALID_INPUT', 'Please choose a role.');
  const { userId, role } = parsed.data;

  const target = await manageableMember(session, userId);
  if (!target) return err('NOT_FOUND', 'That member can’t be changed.');
  if (target.role.name === role) return ok(null);

  try {
    const roleRow = await db.role.findUniqueOrThrow({
      where: { organizationId_name: { organizationId, name: role } },
      select: { id: true },
    });
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { roleId: roleRow.id } }),
      db.auditLog.create({
        data: {
          organizationId,
          userId: actorId,
          action: 'member.role_changed',
          entityType: 'User',
          entityId: userId,
          previousValue: { role: target.role.name },
          newValue: { role },
          metadata: { name: target.name },
        },
      }),
    ]);
  } catch (error) {
    logger.error('settings.role_change_failed', {
      organizationId,
      error: String(error),
    });
    return err('UPDATE_FAILED', 'We couldn’t change the role. Try again.');
  }

  revalidatePath('/settings/members');
  return ok(null);
}

export async function removeMember(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();
  const { organizationId, id: actorId } = session.user;
  if (!isAdmin(session.user.roleName)) return err('FORBIDDEN', NOT_ADMIN);

  const parsed = removeMemberSchema.safeParse(input);
  if (!parsed.success) return err('INVALID_INPUT', 'Please choose a member.');
  const { userId } = parsed.data;

  const target = await manageableMember(session, userId);
  if (!target) return err('NOT_FOUND', 'That member can’t be removed.');

  // Deactivated, not deleted: their decisions and audit history stay
  // attributed to them. lib/auth.ts ends their session within a minute.
  try {
    await db.$transaction([
      db.user.update({
        where: { id: userId },
        data: { status: USER_STATUS.deactivated },
      }),
      db.issue.updateMany({
        where: { organizationId, assigneeId: userId },
        data: { assigneeId: null },
      }),
      db.auditLog.create({
        data: {
          organizationId,
          userId: actorId,
          action: 'member.removed',
          entityType: 'User',
          entityId: userId,
          previousValue: { role: target.role.name },
          metadata: { name: target.name },
        },
      }),
    ]);
  } catch (error) {
    logger.error('settings.member_remove_failed', {
      organizationId,
      error: String(error),
    });
    return err('UPDATE_FAILED', 'We couldn’t remove this member. Try again.');
  }

  revalidatePath('/settings/members');
  return ok(null);
}

export async function inviteMember(
  input: unknown,
): Promise<ActionResult<{ url: string }>> {
  const session = await requireSession();
  const { organizationId, id: actorId } = session.user;
  if (!isAdmin(session.user.roleName)) return err('FORBIDDEN', NOT_ADMIN);

  const limit = await rateLimit(`invite:${organizationId}`, 20, 60 * 60_000);
  if (!limit.allowed) {
    return err('RATE_LIMITED', 'Too many invites. Try again in an hour.');
  }

  const parsed = createInvitationSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Enter an email address and choose a role.');
  }
  const { email, role } = parsed.data;

  try {
    const result = await createInvitation({
      organizationId,
      invitedById: actorId,
      email,
      roleName: role,
    });
    if (!result.ok) {
      return err(
        'EMAIL_IN_USE',
        'That email already has an OpsLens account, so it can’t be invited.',
      );
    }
    await db.auditLog.create({
      data: {
        organizationId,
        userId: actorId,
        action: 'member.invited',
        entityType: 'Invitation',
        entityId: result.invitationId,
        newValue: { email, role },
      },
    });
    revalidatePath('/settings/members');
    return ok({ url: result.url });
  } catch (error) {
    logger.error('settings.invite_failed', {
      organizationId,
      error: String(error),
    });
    return err('INVITE_FAILED', 'We couldn’t create the invite. Try again.');
  }
}

export async function revokeInvitation(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();
  const { organizationId, id: actorId } = session.user;
  if (!isAdmin(session.user.roleName)) return err('FORBIDDEN', NOT_ADMIN);

  const parsed = revokeInvitationSchema.safeParse(input);
  if (!parsed.success) return err('INVALID_INPUT', 'Please choose an invite.');
  const { invitationId } = parsed.data;

  try {
    const revoked = await db.$transaction(async (tx) => {
      const result = await tx.invitation.updateMany({
        where: {
          id: invitationId,
          organizationId,
          acceptedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      if (result.count === 0) return false;
      await tx.auditLog.create({
        data: {
          organizationId,
          userId: actorId,
          action: 'member.invite_revoked',
          entityType: 'Invitation',
          entityId: invitationId,
        },
      });
      return true;
    });
    if (!revoked) return err('NOT_FOUND', 'That invite is no longer open.');
  } catch (error) {
    logger.error('settings.invite_revoke_failed', {
      organizationId,
      error: String(error),
    });
    return err('UPDATE_FAILED', 'We couldn’t cancel the invite. Try again.');
  }

  revalidatePath('/settings/members');
  return ok(null);
}
