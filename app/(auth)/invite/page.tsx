import Link from 'next/link';

import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { findOpenInvitation } from '@/lib/invitations';

import { AcceptInviteForm } from './AcceptInviteForm';

// Public: an invite link made in Settings → Members. Only an open invite
// shows the form; the email is the one the invite was made for.
export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const raw = typeof token === 'string' ? token.slice(0, 200) : '';
  const invitation = raw ? await findOpenInvitation(raw) : null;

  return (
    <div className="w-full max-w-md">
      <Card className="w-full py-(--space-8)">
        <Link
          href="/"
          aria-label="OpsLens home"
          className="mb-(--space-12) flex justify-center"
        >
          <BrandMark variant="horizontal" tone="color" size={32} />
        </Link>
        {invitation ? (
          <>
            <h1 className="mb-(--space-2) text-center [font:var(--font-h2)]">
              Join {invitation.organization.name}
            </h1>
            <p className="mb-(--space-6) text-center text-(--color-text-secondary) [font:var(--font-body)]">
              You’ve been invited as {article(invitation.roleName)}{' '}
              {invitation.roleName}. You’ll sign in as{' '}
              <span className="text-(--color-text-primary)">
                {invitation.email}
              </span>
              .
            </p>
            <AcceptInviteForm token={raw} />
          </>
        ) : (
          <>
            <h1 className="mb-(--space-2) text-center [font:var(--font-h2)]">
              This invite can’t be used
            </h1>
            <p className="mb-(--space-6) text-center text-(--color-text-secondary) [font:var(--font-body)]">
              It may have expired, been used already, or been replaced by a
              newer one. Ask whoever invited you for a new link.
            </p>
            <Link href="/login" className="flex justify-center">
              <Button variant="secondary">Go to sign in</Button>
            </Link>
          </>
        )}
      </Card>
    </div>
  );
}

function article(word: string) {
  return /^[AEIOU]/.test(word) ? 'an' : 'a';
}
