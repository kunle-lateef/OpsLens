'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { requestPasswordReset } from './actions';

export function ForgotPasswordForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(formData: FormData) {
    setIsSubmitting(true);
    setFormError(null);

    const result = await requestPasswordReset({
      email: formData.get('email'),
    });

    if (!result.ok) {
      setFormError(result.error.message);
      setIsSubmitting(false);
      return;
    }

    setSubmitted(true);
    setIsSubmitting(false);
  }

  if (submitted) {
    return (
      <p className="text-center text-(--color-text-secondary) [font:var(--font-body)]">
        If an account exists for that email, we&apos;ve sent a link to reset
        your password. It expires in an hour.
      </p>
    );
  }

  return (
    <>
      <p className="mb-(--space-6) text-center text-(--color-text-secondary) [font:var(--font-body)]">
        Enter the email on your account and we&apos;ll send you a link to reset
        your password.
      </p>
      <form action={handleSubmit} className="flex flex-col gap-(--space-4)">
        <Input
          name="email"
          type="email"
          label="Email"
          required
          autoComplete="email"
        />
        {formError && (
          <p
            role="alert"
            className="text-(--color-critical) [font:var(--font-caption)]"
          >
            {formError}
          </p>
        )}
        <Button
          type="submit"
          pending={isSubmitting}
          pendingLabel="Sending…"
          className="mt-(--space-2)"
        >
          Send reset link
        </Button>
      </form>
    </>
  );
}
