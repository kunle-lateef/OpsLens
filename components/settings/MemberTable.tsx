'use client';

import { useState, useTransition } from 'react';
import type { RoleName } from '@prisma/client';
import { toast } from 'sonner';

import {
  changeMemberRole,
  removeMember,
} from '@/app/(dashboard)/settings/actions';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/Dialog';
import { cn } from '@/lib/cn';

import { SELECT_CLASSES } from './fieldStyles';

export type MemberRow = {
  id: string;
  name: string | null;
  email: string;
  role: RoleName;
  isYou: boolean;
  canManage: boolean;
};

export function MemberTable({
  members,
  roles,
}: {
  members: MemberRow[];
  roles: RoleName[];
}) {
  return (
    <div className="overflow-hidden rounded-(--radius-lg) border border-(--color-border-subtle)">
      <table className="w-full border-collapse text-left">
        <thead className="sr-only sm:not-sr-only">
          <tr className="border-b border-(--color-border-subtle) text-(--color-text-tertiary) [font:var(--font-mono-caption)]">
            <th
              scope="col"
              className="px-(--space-4) py-(--space-2) font-normal"
            >
              Name
            </th>
            <th
              scope="col"
              className="px-(--space-4) py-(--space-2) font-normal"
            >
              Role
            </th>
            <th
              scope="col"
              className="px-(--space-4) py-(--space-2) font-normal"
            >
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <MemberTableRow key={member.id} member={member} roles={roles} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MemberTableRow({
  member,
  roles,
}: {
  member: MemberRow;
  roles: RoleName[];
}) {
  const [role, setRole] = useState(member.role);
  const [isPending, startTransition] = useTransition();
  const label = member.name ?? member.email;

  function changeRole(next: RoleName) {
    const previous = role;
    setRole(next);
    startTransition(async () => {
      const result = await changeMemberRole({ userId: member.id, role: next });
      if (!result.ok) {
        setRole(previous);
        toast.error(result.error.message);
        return;
      }
      toast.success(`${label} is now ${next}`);
    });
  }

  return (
    <tr className="border-b border-(--color-border-subtle) last:border-b-0">
      <td className="px-(--space-4) py-(--space-3)">
        <p className="text-(--color-text-primary) [font:var(--font-label-md)]">
          {label}
          {member.isYou && (
            <span className="text-(--color-text-tertiary)"> (you)</span>
          )}
        </p>
        {member.name && (
          <p className="break-all text-(--color-text-secondary) [font:var(--font-caption)]">
            {member.email}
          </p>
        )}
      </td>
      <td className="px-(--space-4) py-(--space-3)">
        {member.canManage ? (
          <select
            aria-label={`Role for ${label}`}
            value={role}
            disabled={isPending}
            onChange={(event) => changeRole(event.target.value as RoleName)}
            className={cn(SELECT_CLASSES, 'h-(--space-9) w-32')}
          >
            {roles.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-(--color-text-secondary) [font:var(--font-body)]">
            {role}
          </span>
        )}
      </td>
      <td className="px-(--space-4) py-(--space-3) text-right">
        {member.canManage && <RemoveMember id={member.id} label={label} />}
      </td>
    </tr>
  );
}

function RemoveMember({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    startTransition(async () => {
      const result = await removeMember({ userId: id });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setOpen(false);
      toast.success(`${label} was removed`);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => setOpen(true)}
        aria-label={`Remove ${label}`}
      >
        Remove
      </Button>
      <DialogContent>
        <DialogTitle>Remove {label}?</DialogTitle>
        <DialogDescription>
          They’ll be signed out within a minute and can’t sign in again. Their
          past decisions stay in the audit log, and issues assigned to them
          become unassigned.
        </DialogDescription>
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
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            size="sm"
            pending={isPending}
            pendingLabel="Removing…"
            onClick={confirm}
          >
            Remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
