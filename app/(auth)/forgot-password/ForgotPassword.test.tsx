import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const canSendEmail = vi.fn();
vi.mock('@/lib/email', () => ({ canSendEmail: () => canSendEmail() }));
const issuePasswordResetToken = vi.fn();
vi.mock('@/lib/password-reset', () => ({
  issuePasswordResetToken: (email: string) => issuePasswordResetToken(email),
}));
vi.mock('@/lib/rate-limit', () => ({
  rateLimit: async () => ({ allowed: true }),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

const { default: ForgotPasswordPage } = await import('./page');
const { requestPasswordReset } = await import('./actions');

beforeEach(() => vi.clearAllMocks());

describe('forgot password', () => {
  it('says resets are unavailable, with no form, when email can’t be sent', async () => {
    canSendEmail.mockReturnValue(false);
    render(<ForgotPasswordPage />);
    expect(screen.getByText(/can't send reset emails yet/i)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /send reset link/i }),
    ).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toBeTruthy();
  });

  it('creates no reset link when email can’t be sent', async () => {
    canSendEmail.mockReturnValue(false);
    const result = await requestPasswordReset({ email: 'owner@example.com' });
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'EMAIL_UNAVAILABLE' },
    });
    expect(issuePasswordResetToken).not.toHaveBeenCalled();
  });

  it('shows the form and issues a link when email works', async () => {
    canSendEmail.mockReturnValue(true);
    render(<ForgotPasswordPage />);
    expect(
      screen.getByRole('button', { name: /send reset link/i }),
    ).toBeTruthy();
    const result = await requestPasswordReset({ email: 'owner@example.com' });
    expect(result.ok).toBe(true);
    expect(issuePasswordResetToken).toHaveBeenCalledWith('owner@example.com');
  });
});
