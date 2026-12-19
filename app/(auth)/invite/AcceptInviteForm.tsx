'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

import { acceptInvite } from './actions';

export function AcceptInviteForm({ token }: { token: string }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(formData: FormData) {
    setFormError(null);
    const password = formData.get('password');
    if (password !== formData.get('confirmPassword')) {
      setFormError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    const result = await acceptInvite({
      token,
      name: formData.get('name'),
      password,
    });
    if (!result.ok) {
      setFormError(result.error.message);
      setIsSubmitting(false);
      return;
    }
    router.push('/login?joined=success');
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-(--space-4)">
      <Input
        name="name"
        label="Your name"
        required
        maxLength={100}
        autoComplete="name"
      />
      <Input
        name="password"
        type="password"
        label="Password"
        hint="At least 8 characters."
        required
        minLength={8}
        autoComplete="new-password"
      />
      <Input
        name="confirmPassword"
        type="password"
        label="Confirm password"
        required
        minLength={8}
        autoComplete="new-password"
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
        pendingLabel="Joining…"
        className="mt-(--space-2)"
      >
        Join workspace
      </Button>
    </form>
  );
}
