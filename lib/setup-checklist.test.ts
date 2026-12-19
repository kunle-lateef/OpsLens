import { describe, expect, it } from 'vitest';

import { setupProgress, setupSteps, type SetupFacts } from './setup-checklist';

const none: SetupFacts = {
  hasDeliveries: false,
  hasOrders: false,
  hasFinishedImport: false,
  hasDecision: false,
  pendingIssueId: null,
  hasTeammate: false,
};
const admin = { canUpload: true, canInvite: true };

describe('setupSteps', () => {
  it('starts with five open steps in order, each with what to do next', () => {
    const steps = setupSteps(none, admin);
    expect(steps.map((s) => s.key)).toEqual([
      'deliveries',
      'checked',
      'orders',
      'decision',
      'teammate',
    ]);
    expect(steps.every((s) => !s.done)).toBe(true);
    expect(steps[0].next).toEqual({
      kind: 'link',
      label: 'Upload deliveries',
      href: '/data/new',
    });
    expect(steps[1].next).toEqual({
      kind: 'note',
      text: 'After your first upload',
    });
    expect(steps[3].next).toEqual({ kind: 'note', text: 'None waiting yet' });
    expect(steps[4].next).toEqual({
      kind: 'link',
      label: 'Invite',
      href: '/settings/members',
    });
    expect(setupProgress(steps)).toEqual({ done: 0, total: 5 });
  });

  it('ticks steps from the facts and drops their next action', () => {
    const steps = setupSteps(
      {
        ...none,
        hasDeliveries: true,
        hasFinishedImport: true,
        pendingIssueId: 'issue-1',
      },
      admin,
    );
    expect(setupProgress(steps)).toEqual({ done: 2, total: 5 });
    expect(steps[0].next).toBeNull();
    expect(steps[3].next).toEqual({
      kind: 'link',
      label: 'Decide',
      href: '/issues/issue-1',
    });
  });

  it('says who can do a step instead of linking to a page that refuses', () => {
    const steps = setupSteps(none, { canUpload: false, canInvite: false });
    expect(steps[0].next).toEqual({
      kind: 'note',
      text: 'An analyst or admin can do this',
    });
    expect(steps[4].next).toEqual({
      kind: 'note',
      text: 'An admin can do this',
    });
  });

  it('never promises an issue or a time', () => {
    const text = setupSteps(none, admin)
      .map((s) => `${s.title} ${s.detail}`)
      .join(' ');
    expect(text).not.toMatch(/\bmin\b|minutes|first issue/i);
  });
});
