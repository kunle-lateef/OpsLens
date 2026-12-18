import type { IssueStatus } from '@prisma/client';

import { IssueStatusControls } from '@/components/issues/IssueStatusControls';
import { OwnerMenu, StatusMenu } from '@/components/issues/IssuePropertyMenus';
import { cn } from '@/lib/cn';
import type { AssignableMember } from '@/lib/issue-members';

type IssuePropertiesProps = {
  issueId: string;
  status: IssueStatus;
  owner: { id: string; name: string } | null;
  members: AssignableMember[];
  currentUserId: string;
  /** Analysts and up; Viewers see the same rows as plain text. */
  canEdit: boolean;
  /** "Resolved Mon 11:42 · Tunde", shown instead of the close buttons. */
  closedNote: string | null;
  /** The Issues side panel leaves closing to the full page. */
  showClose?: boolean;
  className?: string;
};

/**
 * What a person sets on an issue (UX audit item 7, Figma 346:4439): Status
 * and Owner, each a menu that saves on pick, with Resolve and "Close: not a
 * real issue" beside Status. OpsLens's own figures (severity, priority,
 * confidence) sit apart in PriorityFacts and stay read-only.
 */
export function IssueProperties({
  issueId,
  status,
  owner,
  members,
  currentUserId,
  canEdit,
  closedNote,
  showClose = true,
  className,
}: IssuePropertiesProps) {
  const closed = status === 'Resolved' || status === 'Dismissed';
  const label =
    'pt-(--space-1-5) text-(--color-text-secondary) [font:var(--font-caption)]';

  return (
    <section
      aria-label="Status and owner"
      className={cn(
        'grid grid-cols-[var(--space-20)_minmax(0,1fr)] gap-x-(--space-3) gap-y-(--space-2)',
        className,
      )}
    >
      <span className={label}>Status</span>
      <StatusMenu issueId={issueId} status={status} canEdit={canEdit} />
      <span className={label}>Owner</span>
      <OwnerMenu
        issueId={issueId}
        owner={owner}
        members={members}
        currentUserId={currentUserId}
        canEdit={canEdit && !closed}
      />
      {!showClose ? null : closed ? (
        <p className="col-start-2 text-(--color-text-secondary) [font:var(--font-caption)]">
          {closedNote ?? (status === 'Resolved' ? 'Resolved' : 'Closed')}. If
          the same pattern comes back, OpsLens raises a new issue.
        </p>
      ) : (
        canEdit && (
          <>
            <div className="col-start-2">
              <IssueStatusControls
                issueId={issueId}
                status={status}
                mode="close"
              />
            </div>
            <p className="col-span-2 text-(--color-text-tertiary) [font:var(--font-caption)]">
              Status and Owner save as soon as you pick, and show in Activity.
              Closing doesn’t change any decision on a suggested next step.
            </p>
          </>
        )
      )}
    </section>
  );
}
