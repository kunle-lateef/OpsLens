import { describe, expect, it, vi, beforeEach } from 'vitest';

const tx = {
  invitation: { updateMany: vi.fn() },
  role: { findUniqueOrThrow: vi.fn() },
  user: { create: vi.fn() },
  auditLog: { create: vi.fn() },
};
const mockDb = {
  user: { findFirst: vi.fn() },
  invitation: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  $transaction: vi.fn((arg: unknown) =>
    typeof arg === 'function' ? arg(tx) : Promise.all(arg as unknown[]),
  ),
};
vi.mock('@/lib/db', () => ({ db: mockDb }));
vi.mock('@/lib/env', () => ({
  env: { NEXT_PUBLIC_APP_URL: 'https://opslens.example.com' },
}));
vi.mock('@/lib/password', () => ({ hashPassword: vi.fn(async () => 'hash') }));

const { acceptInvitation, createInvitation, findOpenInvitation } =
  await import('./invitations');

const now = new Date('2026-12-08T10:00:00Z');
const open = {
  id: 'inv',
  organizationId: 'org',
  email: 'ada@example.com',
  roleName: 'Analyst',
  acceptedAt: null,
  revokedAt: null,
  expiresAt: new Date('2026-12-10T00:00:00Z'),
  organization: { name: 'Oja Home' },
};

beforeEach(() => vi.clearAllMocks());

describe('createInvitation', () => {
  it('refuses an email that already has an account', async () => {
    mockDb.user.findFirst.mockResolvedValueOnce({ id: 'u' });
    const result = await createInvitation({
      organizationId: 'org',
      invitedById: 'admin',
      email: 'ada@example.com',
      roleName: 'Analyst',
    });
    expect(result).toEqual({ ok: false, reason: 'email-in-use' });
    expect(mockDb.invitation.create).not.toHaveBeenCalled();
  });

  it('stores only a hash and returns a link carrying the raw token', async () => {
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    mockDb.invitation.create.mockResolvedValueOnce({ id: 'inv' });
    const result = await createInvitation({
      organizationId: 'org',
      invitedById: 'admin',
      email: 'ada@example.com',
      roleName: 'Analyst',
      now,
    });
    if (!result.ok) throw new Error('expected ok');
    const token = new URL(result.url).searchParams.get('token')!;
    const stored = mockDb.invitation.create.mock.calls[0][0].data;
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.expiresAt).toEqual(new Date('2026-12-15T10:00:00Z'));
  });
});

describe('findOpenInvitation', () => {
  it('treats used, revoked and expired invites as gone', async () => {
    for (const invite of [
      { ...open, acceptedAt: now },
      { ...open, revokedAt: now },
      { ...open, expiresAt: now },
    ]) {
      mockDb.invitation.findUnique.mockResolvedValueOnce(invite);
      expect(await findOpenInvitation('raw', now)).toBeNull();
    }
  });
});

describe('acceptInvitation', () => {
  it('creates an active user with the invite’s email and role', async () => {
    mockDb.invitation.findUnique.mockResolvedValueOnce(open);
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    tx.invitation.updateMany.mockResolvedValueOnce({ count: 1 });
    tx.role.findUniqueOrThrow.mockResolvedValueOnce({ id: 'role' });
    tx.user.create.mockResolvedValueOnce({ id: 'new' });

    const result = await acceptInvitation(
      'raw',
      { name: 'Ada', password: 'longenough' },
      now,
    );

    expect(result).toEqual({ ok: true, email: 'ada@example.com' });
    expect(tx.user.create.mock.calls[0][0].data).toMatchObject({
      organizationId: 'org',
      email: 'ada@example.com',
      roleId: 'role',
      status: 'active',
    });
    expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe(
      'member.joined',
    );
  });

  it('loses the race when the link was claimed first', async () => {
    mockDb.invitation.findUnique.mockResolvedValueOnce(open);
    mockDb.user.findFirst.mockResolvedValueOnce(null);
    tx.invitation.updateMany.mockResolvedValueOnce({ count: 0 });

    const result = await acceptInvitation(
      'raw',
      { name: 'Ada', password: 'longenough' },
      now,
    );

    expect(result).toEqual({ ok: false, reason: 'invalid-or-expired' });
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});
