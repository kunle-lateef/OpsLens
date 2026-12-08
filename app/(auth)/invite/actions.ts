'use server';

import { headers } from 'next/headers';

import { acceptInvitation } from '@/lib/invitations';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { err, ok, type ActionResult } from '@/lib/result';
import { acceptInvitationSchema } from '@/lib/validators/settings';

export async function acceptInvite(
  input: unknown,
): Promise<ActionResult<null>> {
  const headersList = await headers();
  const ip = headersList.get('x-forwarded-for') ?? 'unknown';

  // Same token-guessing surface as password reset, so the same limit.
  const limit = await rateLimit(`invite-accept:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return err('RATE_LIMITED', 'Too many attempts. Try again in a minute.');
  }

  const parsed = acceptInvitationSchema.safeParse(input);
  if (!parsed.success) {
    return err(
      'INVALID_INPUT',
      'Enter your name and a password of at least 8 characters.',
    );
  }

  try {
    const outcome = await acceptInvitation(parsed.data.token, {
      name: parsed.data.name,
      password: parsed.data.password,
    });
    if (!outcome.ok) {
      return outcome.reason === 'email-in-use'
        ? err(
            'EMAIL_IN_USE',
            'This email already has an OpsLens account. Sign in instead.',
          )
        : err(
            'INVALID_TOKEN',
            'This invite link is invalid, used or expired. Ask for a new one.',
          );
    }
    return ok(null);
  } catch (error) {
    logger.error('invite.accept_failed', { error: String(error) });
    return err(
      'ACCEPT_FAILED',
      'We couldn’t join you to the workspace. Try again.',
    );
  }
}
