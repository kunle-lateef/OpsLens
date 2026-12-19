import { cookies } from 'next/headers';
import { cache } from 'react';

import { db } from '@/lib/db';
import {
  setupHiddenCookie,
  setupSteps,
  type SetupStep,
} from '@/lib/setup-checklist';

/**
 * The setup checklist for this organization, or null when every step is
 * done or it's hidden in this browser. Every tick is a count over this
 * organization's own rows. Callers drop it for a sample workspace (the
 * layout runs this alongside the organization lookup, not after it).
 * Cached per request, so the layout and the Brief share one set of counts
 * (the arguments are primitives because cache() compares them by identity).
 */
export const getSetupChecklist = cache(async function getSetupChecklist(
  organizationId: string,
  canUpload: boolean,
  canInvite: boolean,
): Promise<SetupStep[] | null> {
  const cookieStore = await cookies();
  if (cookieStore.get(setupHiddenCookie(organizationId))) return null;

  const [
    deliveries,
    orders,
    finishedImport,
    decided,
    pending,
    members,
    invitations,
  ] = await Promise.all([
    db.delivery.count({ where: { organizationId }, take: 1 }),
    db.order.count({ where: { organizationId }, take: 1 }),
    db.dataImport.findFirst({
      where: {
        organizationId,
        status: { in: ['Completed', 'PartiallyCompleted'] },
      },
      select: { id: true },
    }),
    db.recommendation.findFirst({
      where: { organizationId, status: { not: 'Pending' } },
      select: { id: true },
    }),
    db.recommendation.findFirst({
      where: { organizationId, status: 'Pending' },
      orderBy: [
        { issue: { priorityScore: { sort: 'desc', nulls: 'last' } } },
        { createdAt: 'desc' },
      ],
      select: { issueId: true },
    }),
    db.user.count({ where: { organizationId }, take: 2 }),
    db.invitation.count({ where: { organizationId }, take: 1 }),
  ]);

  const steps = setupSteps(
    {
      hasDeliveries: deliveries > 0,
      hasOrders: orders > 0,
      hasFinishedImport: finishedImport !== null,
      hasDecision: decided !== null,
      pendingIssueId: pending?.issueId ?? null,
      hasTeammate: members > 1 || invitations > 0,
    },
    { canUpload, canInvite },
  );
  return steps.every((step) => step.done) ? null : steps;
});
