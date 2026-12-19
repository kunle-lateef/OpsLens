'use client';

import { useTransition } from 'react';
import type { RoleName } from '@prisma/client';
import { toast } from 'sonner';

import { revokeInvitation } from '@/app/(dashboard)/settings/actions';
import { Button } from '@/components/ui/Button';

export function PendingInvites({
  invitations,
}: {
  invitations: { id: string; email: string; role: RoleName; expires: string }[];
}) {
  return (
    <section
      aria-labelledby="invites-heading"
      className="flex flex-col gap-(--space-3)"
    >
      <h2
        id="invites-heading"
        className="text-(--color-text-primary) [font:var(--font-h3)]"
      >
        Open invites
      </h2>
      <ul className="flex flex-col rounded-(--radius-lg) border border-(--color-border-subtle)">
        {invitations.map((invite) => (
          <InviteRow key={invite.id} invite={invite} />
        ))}
      </ul>
      <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
        Each link works once. Making a new invite for the same email replaces
        the old link.
      </p>
    </section>
  );
}

function InviteRow({
  invite,
}: {
  invite: { id: string; email: string; role: RoleName; expires: string };
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <li className="flex flex-wrap items-center gap-(--space-3) border-b border-(--color-border-subtle) px-(--space-4) py-(--space-3) last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="break-all text-(--color-text-primary) [font:var(--font-label-md)]">
          {invite.email}
        </p>
        <p className="text-(--color-text-secondary) [font:var(--font-caption)]">
          {invite.role} · link expires {invite.expires}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        pending={isPending}
        pendingLabel="Cancelling…"
        aria-label={`Cancel invite for ${invite.email}`}
        onClick={() =>
          startTransition(async () => {
            const result = await revokeInvitation({ invitationId: invite.id });
            if (!result.ok) toast.error(result.error.message);
            else toast.success('Invite cancelled');
          })
        }
      >
        Cancel invite
      </Button>
    </li>
  );
}
