import { describe, expect, it } from 'vitest';

import { assignableRoles, canManageMember, isAdmin } from '@/lib/settings';
import {
  acceptInvitationSchema,
  createInvitationSchema,
  updateWorkspaceSchema,
} from '@/lib/validators/settings';

describe('isAdmin', () => {
  it('is true only for Owner and Admin', () => {
    expect(isAdmin('Owner')).toBe(true);
    expect(isAdmin('Admin')).toBe(true);
    expect(isAdmin('Manager')).toBe(false);
    expect(isAdmin('Viewer')).toBe(false);
  });
});

describe('assignableRoles', () => {
  it('never offers Owner, and offers nothing to non-admins', () => {
    expect(assignableRoles('Owner')).toEqual([
      'Admin',
      'Manager',
      'Analyst',
      'Viewer',
    ]);
    expect(assignableRoles('Admin')).not.toContain('Owner');
    expect(assignableRoles('Analyst')).toEqual([]);
  });
});

describe('canManageMember', () => {
  const admin = { id: 'a', role: 'Admin' as const };

  it('lets an admin manage another non-Owner member', () => {
    expect(canManageMember(admin, { id: 'b', role: 'Viewer' })).toBe(true);
    expect(canManageMember(admin, { id: 'b', role: 'Admin' })).toBe(true);
  });

  it('never allows acting on yourself or on the Owner', () => {
    expect(canManageMember(admin, { id: 'a', role: 'Admin' })).toBe(false);
    expect(canManageMember(admin, { id: 'o', role: 'Owner' })).toBe(false);
    expect(
      canManageMember({ id: 'o', role: 'Owner' }, { id: 'o', role: 'Owner' }),
    ).toBe(false);
  });

  it('never lets a non-admin manage anyone', () => {
    expect(
      canManageMember(
        { id: 'm', role: 'Manager' },
        { id: 'v', role: 'Viewer' },
      ),
    ).toBe(false);
  });
});

describe('settings validators', () => {
  it('rejects an unknown time zone and industry', () => {
    const valid = {
      name: 'Oja Home',
      industry: 'E-commerce',
      timezone: 'Africa/Lagos',
      weeklyReportEnabled: true,
    };
    expect(updateWorkspaceSchema.safeParse(valid).success).toBe(true);
    expect(
      updateWorkspaceSchema.safeParse({ ...valid, timezone: 'Mars/Base' })
        .success,
    ).toBe(false);
    expect(
      updateWorkspaceSchema.safeParse({ ...valid, industry: 'Banking' })
        .success,
    ).toBe(false);
  });

  it('lower-cases invite emails and refuses Owner invites', () => {
    const parsed = createInvitationSchema.parse({
      email: ' Ada@Example.COM ',
      role: 'Analyst',
    });
    expect(parsed.email).toBe('ada@example.com');
    expect(
      createInvitationSchema.safeParse({
        email: 'ada@example.com',
        role: 'Owner',
      }).success,
    ).toBe(false);
  });

  it('requires a password of at least 8 characters to accept', () => {
    expect(
      acceptInvitationSchema.safeParse({
        token: 't',
        name: 'Ada',
        password: 'short',
      }).success,
    ).toBe(false);
  });
});
