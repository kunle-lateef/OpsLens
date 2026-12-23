import Link from 'next/link';

import { BrandMark } from '@/components/ui/BrandMark';
import { Card } from '@/components/ui/Card';
import { canSendEmail } from '@/lib/email';
import { ForgotPasswordForm } from './ForgotPasswordForm';

// Without a way to send email there is no reset link to offer, so the page
// says that instead of showing a form that can't work (see lib/email.ts).
export default function ForgotPasswordPage() {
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
        <h1 className="mb-(--space-2) text-center [font:var(--font-h2)]">
          Reset your password
        </h1>
        {canSendEmail() ? (
          <ForgotPasswordForm />
        ) : (
          <p className="text-center text-(--color-text-secondary) [font:var(--font-body)]">
            OpsLens can&apos;t send reset emails yet, so passwords can&apos;t be
            reset here. If your browser or password manager saved your password,
            you can still sign in with it.
          </p>
        )}
        <Link
          href="/login"
          className="mt-(--space-6) block text-(--color-text-secondary) [font:var(--font-label)] hover:text-(--color-text-primary)"
        >
          Back to sign in
        </Link>
      </Card>
    </div>
  );
}
