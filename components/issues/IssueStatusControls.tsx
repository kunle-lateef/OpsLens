'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/Dialog';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/Popover';
import { updateIssueStatus } from '@/app/(dashboard)/issues/actions';

type IssueStatusControlsProps = {
  issueId: string;
  status:
    | 'Detected'
    | 'Reviewed'
    | 'Acknowledged'
    | 'InProgress'
    | 'Resolved'
    | 'Dismissed';
  /**
   * 'all' (default): every move as a row of buttons. 'progress': a quiet
   * "Change" menu with the moves that keep the issue open, for the Status
   * fact on Issue Detail. 'close': "Resolve" and "Close: not a real issue",
   * each confirmed first, for the properties panel on Issue Detail.
   */
  mode?: 'all' | 'progress' | 'close';
};

// Resolved and Dismissed are the two statuses IssueStatusControls itself
// treats as final (see the early return below) — neither has an undo path
// in the UI, so both get a confirmation step; Acknowledge/Start progress
// don't, since those are freely reversible.
const ACTIONS: {
  status: 'Acknowledged' | 'InProgress' | 'Resolved' | 'Dismissed';
  label: string;
  /** What its button says while the move saves (UX audit r5). */
  pendingLabel: string;
  closeLabel?: string;
  confirm?: { title: string; description: string; confirmLabel: string };
}[] = [
  { status: 'Acknowledged', label: 'Acknowledge', pendingLabel: 'Saving…' },
  { status: 'InProgress', label: 'Start progress', pendingLabel: 'Saving…' },
  {
    status: 'Resolved',
    label: 'Resolve',
    pendingLabel: 'Resolving…',
    closeLabel: 'Resolve',
    confirm: {
      title: 'Resolve this issue?',
      description:
        "This marks the issue as resolved and can't be undone here — if the same pattern reappears, OpsLens will raise it as a new issue rather than reopening this one.",
      confirmLabel: 'Resolve issue',
    },
  },
  {
    status: 'Dismissed',
    label: 'Dismiss',
    pendingLabel: 'Closing…',
    closeLabel: 'Close: not a real issue',
    confirm: {
      title: 'Close this as not a real issue?',
      description:
        "This closes the issue as dismissed and can't be undone here. If the same pattern comes back, OpsLens raises a new issue rather than reopening this one.",
      confirmLabel: 'Close issue',
    },
  },
];

const STATUS_TOAST: Record<
  'Acknowledged' | 'InProgress' | 'Resolved' | 'Dismissed',
  string
> = {
  Acknowledged: 'Issue acknowledged',
  InProgress: 'Issue marked in progress',
  Resolved: 'Issue resolved',
  Dismissed: 'Issue closed as not a real issue',
};

export function IssueStatusControls({
  issueId,
  status,
  mode = 'all',
}: IssueStatusControlsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);

  if (status === 'Resolved' || status === 'Dismissed') {
    return null;
  }

  function handleClick(
    nextStatus: 'Acknowledged' | 'InProgress' | 'Resolved' | 'Dismissed',
  ) {
    setError(null);
    setPressed(nextStatus);
    startTransition(async () => {
      const result = await updateIssueStatus({ issueId, status: nextStatus });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      toast.success(STATUS_TOAST[nextStatus]);
      router.refresh();
    });
  }

  const errorLine = error && (
    <p
      role="alert"
      className="text-(--color-critical) [font:var(--font-caption)]"
    >
      {error}
    </p>
  );

  if (mode === 'progress') {
    const moves = ACTIONS.filter(
      (action) => !action.confirm && action.status !== status,
    );
    if (moves.length === 0) return null;
    return (
      <span className="inline-flex flex-col">
        <Popover>
          <PopoverTrigger
            aria-label="Change status"
            disabled={isPending}
            className="rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none disabled:opacity-50"
          >
            Change
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="flex min-w-(--space-40) flex-col p-(--space-1)"
          >
            {moves.map((action) => (
              <PopoverClose key={action.status} asChild>
                <button
                  type="button"
                  onClick={() => handleClick(action.status)}
                  className="rounded-(--radius-sm) px-(--space-3) py-(--space-2) text-left text-(--color-text-primary) [font:var(--font-label-md)] hover:bg-(--color-surface-base) focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none"
                >
                  {action.label}
                </button>
              </PopoverClose>
            ))}
          </PopoverContent>
        </Popover>
        {errorLine}
      </span>
    );
  }

  const visible = ACTIONS.filter(
    (action) =>
      action.status !== status && (mode === 'all' || Boolean(action.confirm)),
  );

  return (
    <div className="flex flex-col gap-(--space-2)">
      <div className="flex flex-wrap gap-(--space-2)">
        {visible.map((action) =>
          action.confirm ? (
            <Dialog key={action.status}>
              <DialogTrigger asChild>
                <Button
                  size="sm"
                  variant={
                    action.status === 'Dismissed' ? 'ghost' : 'secondary'
                  }
                  disabled={isPending}
                  pending={isPending && pressed === action.status}
                  pendingLabel={action.pendingLabel}
                >
                  {mode === 'close'
                    ? (action.closeLabel ?? action.label)
                    : action.label}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>{action.confirm.title}</DialogTitle>
                <DialogDescription>
                  {action.confirm.description}
                </DialogDescription>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button size="sm" variant="secondary">
                      Cancel
                    </Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleClick(action.status)}
                    >
                      {action.confirm.confirmLabel}
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : (
            <Button
              key={action.status}
              size="sm"
              variant="secondary"
              disabled={isPending}
              pending={isPending && pressed === action.status}
              pendingLabel={action.pendingLabel}
              onClick={() => handleClick(action.status)}
            >
              {action.label}
            </Button>
          ),
        )}
      </div>
      {errorLine}
    </div>
  );
}
