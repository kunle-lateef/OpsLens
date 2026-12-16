'use client';

import { signOut } from 'next-auth/react';

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: '/' })}
      className="flex min-h-(--space-12) w-full items-center rounded-(--radius-lg) border border-(--color-border-subtle) px-(--space-4) text-left text-(--color-critical) [font:var(--font-body)] hover:bg-(--color-surface-elevated) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
    >
      Sign out
    </button>
  );
}
