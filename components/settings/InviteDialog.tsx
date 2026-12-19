'use client';

import { useState, useTransition } from 'react';
import type { RoleName } from '@prisma/client';

import { inviteMember } from '@/app/(dashboard)/settings/actions';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { INVITE_TTL_DAYS } from '@/lib/invite-config';

import { FIELD_LABEL_CLASSES, SELECT_CLASSES } from './fieldStyles';

// Invite links, no email (developer-approved): the admin copies the link
// and sends it themselves. The link is shown once, here.
export function InviteDialog({ roles }: { roles: RoleName[] }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  function reset(next: boolean) {
    setOpen(next);
    if (!next) {
      setLink(null);
      setError(null);
      setCopied(false);
    }
  }

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await inviteMember({
        email: formData.get('email'),
        role: formData.get('role'),
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setLink(result.data.url);
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Couldn’t copy. Select the link and copy it yourself.');
    }
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        Invite a teammate
      </Button>
      <DialogContent className="max-w-md">
        <DialogTitle>Invite a teammate</DialogTitle>
        {link ? (
          <>
            <DialogDescription>
              Send this link to them yourself. It works once and expires in{' '}
              {INVITE_TTL_DAYS} days. You won’t see it again after closing.
            </DialogDescription>
            <div className="mb-(--space-4) flex flex-col gap-(--space-2)">
              <label htmlFor="invite-link" className={FIELD_LABEL_CLASSES}>
                Invite link
              </label>
              <input
                id="invite-link"
                readOnly
                value={link}
                onFocus={(event) => event.currentTarget.select()}
                className="h-(--space-10) w-full rounded-(--radius-md) border border-(--color-border-control) bg-(--color-surface-base) px-(--space-3) text-(--color-text-primary) [font:var(--font-mono-label)]"
              />
            </div>
            {error && (
              <p
                role="alert"
                className="mb-(--space-3) text-(--color-critical) [font:var(--font-caption)]"
              >
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" size="sm" variant="ghost">
                  Done
                </Button>
              </DialogClose>
              <Button type="button" size="sm" onClick={copy}>
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form action={submit} className="flex flex-col gap-(--space-4)">
            <DialogDescription className="mb-0">
              OpsLens makes a link for you to send. No email is sent.
            </DialogDescription>
            <Input
              name="email"
              type="email"
              label="Email"
              required
              maxLength={200}
              autoComplete="off"
            />
            <div className="flex flex-col gap-(--space-2)">
              <label htmlFor="invite-role" className={FIELD_LABEL_CLASSES}>
                Role
              </label>
              <select
                id="invite-role"
                name="role"
                defaultValue="Analyst"
                className={SELECT_CLASSES}
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
            {error && (
              <p
                role="alert"
                className="text-(--color-critical) [font:var(--font-caption)]"
              >
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" size="sm" variant="ghost">
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                size="sm"
                pending={isPending}
                pendingLabel="Creating…"
              >
                Create invite link
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
