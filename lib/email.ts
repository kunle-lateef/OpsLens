import { logger } from '@/lib/logger';

// Single entry point for transactional email — features call sendEmail(),
// never a provider SDK directly, same shape as lib/analytics.ts's track().
//
// No email provider is wired in yet (that's a developer decision to make
// once — e.g. Resend, matching the rest of the stack's Vercel-first
// defaults). Until one is chosen:
// - In local development the message is logged, so its link can be opened.
// - In production nothing is sent or logged: a reset link in the logs would
//   let anyone who can read them take over the account (security.md's
//   Logging rules). Features check canSendEmail() first and say plainly
//   that they're unavailable, rather than claiming an email went out.
type EmailMessage = {
  to: string;
  subject: string;
  body: string;
};

/** Whether a message would reach anyone. Check before promising an email. */
export function canSendEmail(): boolean {
  return process.env.NODE_ENV !== 'production';
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  if (!canSendEmail()) {
    throw new Error('No email provider is configured.');
  }
  logger.info('email.logged_for_development', {
    to: message.to,
    subject: message.subject,
    body: message.body,
  });
}
