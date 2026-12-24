'use server';

import { revalidatePath } from 'next/cache';
import { RoleName } from '@prisma/client';
import { requireSession, hasMinimumRole } from '@/lib/authz';
import { USER_STATUS } from '@/lib/settings';
import { db } from '@/lib/db';
import {
  updateIssueStatusSchema,
  assignIssueSchema,
  decideOnRecommendationSchema,
  loadEvidenceRecordsSchema,
} from '@/lib/validators/issues';
import { submitCauseFeedbackSchema } from '@/lib/validators/feedback';
import { causeFeedbackId } from '@/lib/cause-feedback';
import { track } from '@/lib/analytics';
import { logger } from '@/lib/logger';
import { ok, err, type ActionResult } from '@/lib/result';
import {
  getEvidenceRecords,
  type EvidenceRecords,
} from '@/lib/evidence-records-data';

export async function updateIssueStatus(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();

  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot change issue status.');
  }

  const parsed = updateIssueStatusSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please choose a valid status.');
  }
  const { issueId, status } = parsed.data;

  const issue = await db.issue.findUnique({ where: { id: issueId } });
  if (!issue || issue.organizationId !== session.user.organizationId) {
    return err('NOT_FOUND', 'Issue not found.');
  }

  const previousValue = { status: issue.status };
  const timestampField =
    status === 'Acknowledged'
      ? { acknowledgedAt: new Date() }
      : status === 'Resolved'
        ? { resolvedAt: new Date() }
        : {};

  try {
    await db.$transaction([
      db.issue.update({
        where: { id: issueId },
        data: { status, ...timestampField },
      }),
      db.auditLog.create({
        data: {
          organizationId: session.user.organizationId,
          userId: session.user.id,
          action: 'issue.status_changed',
          entityType: 'Issue',
          entityId: issueId,
          previousValue,
          newValue: { status },
        },
      }),
    ]);
  } catch (error) {
    logger.error('issue.status_update_failed', {
      issueId,
      error: String(error),
    });
    return err(
      'UPDATE_FAILED',
      "We couldn't update this issue's status. Please try again.",
    );
  }

  if (status === 'Acknowledged') {
    track('issue_acknowledged', {
      organizationId: session.user.organizationId,
      issueId,
    });
  }

  revalidatePath(`/issues/${issueId}`);
  revalidatePath('/issues');
  revalidatePath('/overview');
  return ok(null);
}

/**
 * Sets an issue's owner, or clears it. Analysts and up, like status. The
 * new owner must be an active, non-Viewer member of the same organization;
 * the issue is looked up by organization too. Written to the audit log so
 * Activity shows who handed it to whom.
 */
export async function assignIssue(input: unknown): Promise<ActionResult<null>> {
  const session = await requireSession();
  const { organizationId } = session.user;

  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot change who owns an issue.');
  }

  const parsed = assignIssueSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please choose someone from the list.');
  }
  const { issueId, assigneeId } = parsed.data;

  const issue = await db.issue.findFirst({
    where: { id: issueId, organizationId },
    select: {
      id: true,
      assigneeId: true,
      assignee: { select: { name: true } },
    },
  });
  if (!issue) return err('NOT_FOUND', 'Issue not found.');

  let assigneeName: string | null = null;
  if (assigneeId !== null) {
    const member = await db.user.findFirst({
      where: {
        id: assigneeId,
        organizationId,
        status: USER_STATUS.active,
        role: { name: { not: RoleName.Viewer } },
      },
      select: { name: true },
    });
    if (!member) {
      return err('INVALID_INPUT', 'That person can’t be given issues.');
    }
    assigneeName = member.name;
  }

  if (issue.assigneeId === assigneeId) return ok(null);

  try {
    await db.$transaction([
      db.issue.update({ where: { id: issueId }, data: { assigneeId } }),
      db.auditLog.create({
        data: {
          organizationId,
          userId: session.user.id,
          action: 'issue.assigned',
          entityType: 'Issue',
          entityId: issueId,
          previousValue: {
            assigneeId: issue.assigneeId,
            assigneeName: issue.assignee?.name ?? null,
          },
          newValue: { assigneeId, assigneeName },
        },
      }),
    ]);
  } catch (error) {
    logger.error('issue.assign_failed', { issueId, error: String(error) });
    return err(
      'UPDATE_FAILED',
      "We couldn't change the owner. Please try again.",
    );
  }

  revalidatePath(`/issues/${issueId}`);
  revalidatePath('/issues');
  return ok(null);
}

export async function decideOnRecommendation(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();

  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot decide on recommendations.');
  }

  const parsed = decideOnRecommendationSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please choose a valid decision.');
  }
  const { recommendationId, decision, note } = parsed.data;

  const recommendation = await db.recommendation.findUnique({
    where: { id: recommendationId },
  });
  if (
    !recommendation ||
    recommendation.organizationId !== session.user.organizationId
  ) {
    return err('NOT_FOUND', 'Recommendation not found.');
  }

  // A human decision is never silently overwritten — see AGENTS.md's
  // Non-Negotiable #3 and architecture.md's Data Flow section. This is the
  // enforcement point: once a Recommendation has left Pending, it stays as
  // immutable historical fact, full stop, regardless of what calls this
  // action next.
  if (recommendation.status !== 'Pending') {
    return err(
      'ALREADY_DECIDED',
      'A decision has already been recorded for this recommendation.',
    );
  }

  try {
    await db.$transaction([
      db.recommendation.update({
        where: { id: recommendationId },
        data: {
          status: decision,
          ...(note
            ? {
                rationale:
                  `${recommendation.rationale ?? ''}\n\nUser note: ${note}`.trim(),
              }
            : {}),
        },
      }),
      db.auditLog.create({
        data: {
          organizationId: session.user.organizationId,
          userId: session.user.id,
          action: 'recommendation.decided',
          entityType: 'Recommendation',
          entityId: recommendationId,
          previousValue: { status: 'Pending' },
          newValue: { status: decision, note },
        },
      }),
    ]);
  } catch (error) {
    logger.error('recommendation.decide_failed', {
      recommendationId,
      error: String(error),
    });
    return err(
      'UPDATE_FAILED',
      "We couldn't record your decision. Please try again.",
    );
  }

  logger.info('recommendation.decided', {
    recommendationId,
    decision,
    userId: session.user.id,
  });
  if (decision === 'Accepted') {
    track('recommendation_accepted', {
      organizationId: session.user.organizationId,
      recommendationId,
    });
  } else if (decision === 'Rejected') {
    track('recommendation_rejected', {
      organizationId: session.user.organizationId,
      recommendationId,
    });
  }

  revalidatePath(`/issues/${recommendation.issueId}`);
  return ok(null);
}

/**
 * The records behind one evidence row, for the records panel. Read-only,
 * so any signed-in member may call it; the query is scoped to the
 * caller's organization, so an evidence id from elsewhere finds nothing.
 */
export async function loadEvidenceRecords(
  input: unknown,
): Promise<ActionResult<EvidenceRecords>> {
  const session = await requireSession();
  const parsed = loadEvidenceRecordsSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'That evidence row can’t be opened.');
  }
  const { organizationId } = session.user;
  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { timezone: true },
  });
  const records = await getEvidenceRecords(
    organizationId,
    parsed.data.evidenceId,
    new Date(),
    organization?.timezone ?? 'UTC',
  );
  if (!records) {
    return err('NOT_FOUND', 'That evidence row wasn’t found.');
  }
  return ok(records);
}

/**
 * Someone's answer to "Does this explanation look right?" under an issue's
 * likely cause. Any member may answer, Viewers included, as on Ask. Each
 * person has one current answer they can change; every version stays in the
 * audit log. It is recorded only: it must never change the cause,
 * confidence, priority, status or a later analysis.
 */
export async function submitCauseFeedback(
  input: unknown,
): Promise<ActionResult<null>> {
  const session = await requireSession();
  const { organizationId, id: userId } = session.user;

  const parsed = submitCauseFeedbackSchema.safeParse(input);
  if (!parsed.success) {
    return err('INVALID_INPUT', 'Please choose one of the answers.');
  }
  const { issueId, answer } = parsed.data;
  // A note explains a disagreement; "Looks right" has none.
  const note = (answer !== 'Helpful' && parsed.data.note) || null;

  const issue = await db.issue.findUnique({
    where: { id: issueId },
    select: {
      organizationId: true,
      insight: { select: { id: true, rootCauseNarrative: true } },
    },
  });
  if (!issue || issue.organizationId !== organizationId) {
    return err('NOT_FOUND', 'Issue not found.');
  }
  if (!issue.insight.rootCauseNarrative) {
    return err('NO_CAUSE', 'This issue has no likely cause to answer about.');
  }

  const id = causeFeedbackId(issue.insight.id, userId);
  try {
    const previous = await db.feedback.findUnique({
      where: { id },
      select: { type: true, comment: true },
    });
    if (previous?.type === answer && previous.comment === note) {
      return ok(null);
    }
    await db.$transaction([
      db.feedback.upsert({
        where: { id },
        create: {
          id,
          organizationId,
          userId,
          targetType: 'Insight',
          targetId: issue.insight.id,
          type: answer,
          comment: note,
        },
        update: { type: answer, comment: note, createdAt: new Date() },
      }),
      db.auditLog.create({
        data: {
          organizationId,
          userId,
          action: 'issue.cause_feedback',
          entityType: 'Issue',
          entityId: issueId,
          ...(previous
            ? {
                previousValue: {
                  answer: previous.type,
                  note: previous.comment,
                },
              }
            : {}),
          newValue: { answer, note },
        },
      }),
    ]);
  } catch (error) {
    logger.error('issue.cause_feedback_failed', {
      issueId,
      error: String(error),
    });
    return err(
      'UPDATE_FAILED',
      "We couldn't save your answer. Please try again.",
    );
  }

  logger.info('issue.cause_feedback', { organizationId, issueId, answer });
  track('ai_feedback_submitted', { organizationId, issueId, type: answer });
  revalidatePath(`/issues/${issueId}`);
  return ok(null);
}
