'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { IssueStatus } from '@prisma/client';

import {
  assignIssue,
  updateIssueStatus,
} from '@/app/(dashboard)/issues/actions';
import { Avatar } from '@/components/ui/Avatar';
import { Check, ChevronDown } from '@/components/ui/icons';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/Popover';
import { cn } from '@/lib/cn';
import type { AssignableMember } from '@/lib/issue-members';
import { ISSUE_STATUS_LABEL } from '@/lib/issues-feed';

/** The dot beside a status, in the menu and its trigger. */
export const STATUS_DOT: Record<IssueStatus, string> = {
  Detected: 'bg-(--color-high)',
  Reviewed: 'bg-(--color-high)',
  Acknowledged: 'bg-(--color-medium)',
  InProgress: 'bg-(--color-brand-accent)',
  Resolved: 'bg-(--color-success)',
  Dismissed: 'bg-(--color-neutral)',
};

// The moves that keep an issue open. Resolve and "Close: not a real issue"
// are buttons beside the menu, each confirmed first, because they can't be
// undone here.
const OPEN_MOVES = [
  { status: 'Acknowledged', toast: 'Issue acknowledged' },
  { status: 'InProgress', toast: 'Issue marked in progress' },
] as const;

const trigger =
  'flex w-full min-w-0 items-center gap-(--space-2) rounded-(--radius-md) border border-(--color-border-subtle) bg-(--color-surface-elevated) px-(--space-2-5) py-(--space-1-5) text-left text-(--color-text-primary) [font:var(--font-label-md)] hover:border-(--color-border-strong) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-60';
const plain =
  'flex min-w-0 items-center gap-(--space-2) px-(--space-2-5) py-(--space-1-5) text-(--color-text-primary) [font:var(--font-label-md)]';
const item =
  'flex w-full items-center gap-(--space-2) rounded-(--radius-sm) px-(--space-2-5) py-(--space-2) text-left text-(--color-text-primary) [font:var(--font-label-md)] hover:bg-(--color-surface-base) focus-visible:bg-(--color-surface-base) focus-visible:outline-none disabled:cursor-default disabled:hover:bg-transparent';

function Dot({ status }: { status: IssueStatus }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-(--space-2) shrink-0 rounded-(--radius-full)',
        STATUS_DOT[status],
      )}
    />
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p
      role="alert"
      className="text-(--color-critical) [font:var(--font-caption)]"
    >
      {error}
    </p>
  ) : null;
}

/**
 * Status on Issue Detail's properties panel: the current status, and a menu
 * of the moves that keep the issue open. Saves on pick. Read-only text for
 * Viewers and once the issue is closed.
 */
export function StatusMenu({
  issueId,
  status,
  canEdit,
}: {
  issueId: string;
  status: IssueStatus;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const closed = status === 'Resolved' || status === 'Dismissed';
  const label = ISSUE_STATUS_LABEL[status];

  if (!canEdit || closed) {
    return (
      <span className={plain}>
        <Dot status={status} />
        {label}
      </span>
    );
  }

  function move(next: (typeof OPEN_MOVES)[number]) {
    setError(null);
    startTransition(async () => {
      const result = await updateIssueStatus({ issueId, status: next.status });
      if (!result.ok) return setError(result.error.message);
      toast.success(next.toast);
      router.refresh();
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-(--space-1)">
      <Popover>
        <PopoverTrigger
          aria-label={`Status: ${label}. Change status`}
          aria-busy={isPending}
          className={trigger}
        >
          <Dot status={status} />
          <span className="min-w-0 flex-1 truncate">
            {isPending ? 'Saving…' : label}
          </span>
          <ChevronDown
            size={16}
            aria-hidden="true"
            className="shrink-0 text-(--color-text-tertiary)"
          />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="flex w-(--radix-popover-trigger-width) min-w-(--space-48) flex-col p-(--space-1)"
        >
          <button type="button" disabled className={item}>
            <Dot status={status} />
            <span className="flex-1">{label}</span>
            <Check
              size={16}
              aria-label="Current"
              className="text-(--color-brand-accent)"
            />
          </button>
          {OPEN_MOVES.filter((m) => m.status !== status).map((m) => (
            <PopoverClose key={m.status} asChild>
              <button type="button" onClick={() => move(m)} className={item}>
                <Dot status={m.status} />
                <span className="flex-1">{ISSUE_STATUS_LABEL[m.status]}</span>
              </button>
            </PopoverClose>
          ))}
        </PopoverContent>
      </Popover>
      <ErrorLine error={error} />
    </div>
  );
}

/**
 * Owner on Issue Detail and the Issues side panel: who has this issue, and a
 * menu to hand it to someone — "Assign to me" first, then everyone who can
 * act on issues, then Unassigned. Saves on pick and shows in Activity.
 */
export function OwnerMenu({
  issueId,
  owner,
  members,
  currentUserId,
  canEdit,
}: {
  issueId: string;
  owner: { id: string; name: string } | null;
  members: AssignableMember[];
  currentUserId: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const current = owner ? (
    <>
      <Avatar name={owner.name} size={20} />
      <span className="min-w-0 flex-1 truncate">{owner.name}</span>
    </>
  ) : (
    <span className="min-w-0 flex-1 truncate text-(--color-text-tertiary)">
      Unassigned
    </span>
  );

  if (!canEdit) return <span className={plain}>{current}</span>;

  const me = members.find((m) => m.id === currentUserId);

  function assign(assigneeId: string | null, name: string | null) {
    setError(null);
    startTransition(async () => {
      const result = await assignIssue({ issueId, assigneeId });
      if (!result.ok) return setError(result.error.message);
      toast.success(
        assigneeId === null
          ? 'Issue unassigned'
          : assigneeId === currentUserId
            ? 'Assigned to you'
            : `Assigned to ${name}`,
      );
      router.refresh();
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-(--space-1)">
      <Popover>
        <PopoverTrigger
          aria-label={`Owner: ${owner?.name ?? 'Unassigned'}. Change owner`}
          aria-busy={isPending}
          className={trigger}
        >
          {isPending ? <span className="flex-1">Saving…</span> : current}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className="shrink-0 text-(--color-text-tertiary)"
          />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="flex max-h-(--space-80) w-(--radix-popover-trigger-width) min-w-(--space-56) flex-col overflow-y-auto p-(--space-1)"
        >
          {me && owner?.id !== me.id && (
            <PopoverClose asChild>
              <button
                type="button"
                onClick={() => assign(me.id, me.name)}
                className={cn(item, 'text-(--color-brand-accent)')}
              >
                <Avatar name={me.name} size={20} />
                Assign to me
              </button>
            </PopoverClose>
          )}
          {members
            // "Assign to me" already covers you, unless you're the owner.
            .filter((m) => m.id !== currentUserId || m.id === owner?.id)
            .map((member) =>
              member.id === owner?.id ? (
                <button key={member.id} type="button" disabled className={item}>
                  <Avatar name={member.name} size={20} />
                  <span className="flex-1 truncate">{member.name}</span>
                  <Check
                    size={16}
                    aria-label="Current"
                    className="text-(--color-brand-accent)"
                  />
                </button>
              ) : (
                <PopoverClose key={member.id} asChild>
                  <button
                    type="button"
                    onClick={() => assign(member.id, member.name)}
                    className={item}
                  >
                    <Avatar name={member.name} size={20} />
                    <span className="flex-1 truncate">{member.name}</span>
                  </button>
                </PopoverClose>
              ),
            )}
          {owner && (
            <PopoverClose asChild>
              <button
                type="button"
                onClick={() => assign(null, null)}
                className={cn(item, 'text-(--color-text-secondary)')}
              >
                Unassigned
              </button>
            </PopoverClose>
          )}
        </PopoverContent>
      </Popover>
      <ErrorLine error={error} />
    </div>
  );
}
