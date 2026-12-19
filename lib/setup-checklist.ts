/**
 * The new-workspace setup checklist (UX audit d3, Figma 353:4810): five
 * steps, each ticked from the workspace's own records, never by hand. The
 * checklist shows on the Brief and as a sidebar item until every step is
 * done or someone hides it in this browser; sample workspaces never see it.
 */

export type SetupStepKey =
  'deliveries' | 'checked' | 'orders' | 'decision' | 'teammate';

export type SetupStep = {
  key: SetupStepKey;
  title: string;
  /** What the step needs, or what it did; never a time estimate. */
  detail: string;
  done: boolean;
  /**
   * What to offer when it isn't done: a link, a waiting note, or a note
   * that someone with more access can do it. Null when done.
   */
  next:
    | { kind: 'link'; label: string; href: string }
    | { kind: 'note'; text: string }
    | null;
};

export type SetupFacts = {
  hasDeliveries: boolean;
  hasOrders: boolean;
  /** An import has finished, so detection has run over it. */
  hasFinishedImport: boolean;
  /** A suggestion was accepted, modified, rejected, dismissed or done. */
  hasDecision: boolean;
  /** The issue behind the top suggestion still waiting, if any. */
  pendingIssueId: string | null;
  /** A second member, or an invitation sent. */
  hasTeammate: boolean;
};

export type SetupAccess = { canUpload: boolean; canInvite: boolean };

const ADMIN_NOTE = { kind: 'note', text: 'An admin can do this' } as const;

export function setupSteps(
  facts: SetupFacts,
  access: SetupAccess,
): SetupStep[] {
  const upload = (label: string) =>
    access.canUpload
      ? ({ kind: 'link', label, href: '/data/new' } as const)
      : ({ kind: 'note', text: 'An analyst or admin can do this' } as const);
  const steps: SetupStep[] = [
    {
      key: 'deliveries',
      title: 'Upload deliveries',
      detail: 'A CSV with when each delivery was due and when it arrived.',
      done: facts.hasDeliveries,
      next: upload('Upload deliveries'),
    },
    {
      key: 'checked',
      title: 'OpsLens checks them',
      detail:
        'After every upload OpsLens looks for what changed, and raises an issue only when something stands out.',
      done: facts.hasFinishedImport,
      next: { kind: 'note', text: 'After your first upload' },
    },
    {
      key: 'orders',
      title: 'Upload orders',
      detail:
        'Lets OpsLens tie late deliveries to the orders and customers they hit.',
      done: facts.hasOrders,
      next: upload('Upload orders'),
    },
    {
      key: 'decision',
      title: 'Decide on a suggestion',
      detail: "Accept, modify or reject OpsLens's first suggested next step.",
      done: facts.hasDecision,
      next: facts.pendingIssueId
        ? {
            kind: 'link',
            label: 'Decide',
            href: `/issues/${facts.pendingIssueId}`,
          }
        : { kind: 'note', text: 'None waiting yet' },
    },
    {
      key: 'teammate',
      title: 'Invite a teammate',
      detail: 'Decisions and owners work best with the people who act on them.',
      done: facts.hasTeammate,
      next: access.canInvite
        ? { kind: 'link', label: 'Invite', href: '/settings/members' }
        : ADMIN_NOTE,
    },
  ];
  return steps.map((step) => (step.done ? { ...step, next: null } : step));
}

/** The cookie that hides the checklist in this browser, per workspace. */
export const setupHiddenCookie = (organizationId: string) =>
  `opslens-setup-hidden-${organizationId}`;

/** "2 of 5" from a step list; the Brief card and the sidebar item share it. */
export function setupProgress(steps: SetupStep[]) {
  return { done: steps.filter((s) => s.done).length, total: steps.length };
}
