import { createHash, randomBytes } from 'crypto';
import type { RoleName } from '@prisma/client';

import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { INVITE_TTL_DAYS } from '@/lib/invite-config';
import { hashPassword } from '@/lib/password';
import { USER_STATUS } from '@/lib/settings';

// Invite links (developer-approved): an Owner or Admin creates a
// single-use link for an email and role from Settings → Members and shares
// it themselves — no email is sent until a provider exists (lib/email.ts).
// Only the sha256 of the token is stored, as for password resets
// (lib/password-reset.ts explains why sha256 rather than scrypt).

export { INVITE_TTL_DAYS };

const TOKEN_BYTES = 32;
const INVITE_TTL_MS = INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function inviteUrl(rawToken: string): string {
  const url = new URL('/invite', env.NEXT_PUBLIC_APP_URL);
  url.searchParams.set('token', rawToken);
  return url.toString();
}

async function emailInUse(email: string): Promise<boolean> {
  const existing = await db.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  });
  return existing !== null;
}

export type CreateInvitationResult =
  | { ok: true; url: string; invitationId: string }
  | { ok: false; reason: 'email-in-use' };

/**
 * Creates an invite and returns its link — the only time the raw token
 * exists. Any earlier open invite for the same email in this organization
 * is revoked, so only the newest link works.
 */
export async function createInvitation(input: {
  organizationId: string;
  invitedById: string;
  email: string;
  roleName: RoleName;
  now?: Date;
}): Promise<CreateInvitationResult> {
  // Emails are unique across OpsLens, and a person belongs to one
  // organization, so an existing account can't be invited.
  if (await emailInUse(input.email)) {
    return { ok: false, reason: 'email-in-use' };
  }

  const now = input.now ?? new Date();
  const rawToken = randomBytes(TOKEN_BYTES).toString('hex');
  const [, invitation] = await db.$transaction([
    db.invitation.updateMany({
      where: {
        organizationId: input.organizationId,
        email: { equals: input.email, mode: 'insensitive' },
        acceptedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    }),
    db.invitation.create({
      data: {
        organizationId: input.organizationId,
        invitedById: input.invitedById,
        email: input.email,
        roleName: input.roleName,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      },
      select: { id: true },
    }),
  ]);
  return { ok: true, url: inviteUrl(rawToken), invitationId: invitation.id };
}

/** An invite that can still be accepted, with its workspace's name. */
export async function findOpenInvitation(rawToken: string, now = new Date()) {
  const invitation = await db.invitation.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { organization: { select: { name: true } } },
  });
  if (
    !invitation ||
    invitation.acceptedAt ||
    invitation.revokedAt ||
    invitation.expiresAt <= now
  ) {
    return null;
  }
  return invitation;
}

export type AcceptInvitationOutcome =
  | { ok: true; email: string }
  | { ok: false; reason: 'invalid-or-expired' | 'email-in-use' };

/**
 * Joins the invite's organization with its role and marks it used, in one
 * transaction. The email is the one the invite was made for — the person
 * accepting chooses only their name and password.
 */
export async function acceptInvitation(
  rawToken: string,
  input: { name: string; password: string },
  now = new Date(),
): Promise<AcceptInvitationOutcome> {
  const invitation = await findOpenInvitation(rawToken, now);
  if (!invitation) return { ok: false, reason: 'invalid-or-expired' };
  if (await emailInUse(invitation.email)) {
    return { ok: false, reason: 'email-in-use' };
  }

  const passwordHash = await hashPassword(input.password);
  const accepted = await db.$transaction(async (tx) => {
    // Claim the invite first, so a second use of the same link loses.
    const claimed = await tx.invitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, revokedAt: null },
      data: { acceptedAt: now },
    });
    if (claimed.count === 0) return false;

    const role = await tx.role.findUniqueOrThrow({
      where: {
        organizationId_name: {
          organizationId: invitation.organizationId,
          name: invitation.roleName,
        },
      },
    });
    const user = await tx.user.create({
      data: {
        organizationId: invitation.organizationId,
        name: input.name,
        email: invitation.email,
        passwordHash,
        roleId: role.id,
        status: USER_STATUS.active,
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: invitation.organizationId,
        userId: user.id,
        action: 'member.joined',
        entityType: 'User',
        entityId: user.id,
        newValue: { role: invitation.roleName },
        metadata: { invitationId: invitation.id },
      },
    });
    return true;
  });

  return accepted
    ? { ok: true, email: invitation.email }
    : { ok: false, reason: 'invalid-or-expired' };
}
