import { afterEach, describe, expect, it, vi } from 'vitest';

import { canSendEmail, sendEmail } from './email';

const message = {
  to: 'owner@example.com',
  subject: 'Reset your OpsLens password',
  body: 'https://opslens.example.com/reset-password?token=secret-token',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('sendEmail without a provider', () => {
  it('never logs the message in production, and fails instead of pretending', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const outputs = (['log', 'warn', 'error'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );

    expect(canSendEmail()).toBe(false);
    await expect(sendEmail(message)).rejects.toThrow(/no email provider/i);
    for (const output of outputs) expect(output).not.toHaveBeenCalled();
  });

  it('logs the message in local development, so its link can be opened', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    expect(canSendEmail()).toBe(true);
    await sendEmail(message);
    expect(log.mock.calls[0][0]).toContain('secret-token');
  });
});
