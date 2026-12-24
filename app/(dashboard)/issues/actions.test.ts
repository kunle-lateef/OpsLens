import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  issue: { findUnique: vi.fn(), update: vi.fn() },
  insight: { update: vi.fn() },
  feedback: { findUnique: vi.fn(), upsert: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
}));
const requireSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ db }));
vi.mock('@/lib/authz', () => ({ requireSession, hasMinimumRole: vi.fn() }));
vi.mock('@/lib/evidence-records-data', () => ({ getEvidenceRecords: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const { submitCauseFeedback } = await import('./actions');

const issue = {
  organizationId: 'org-1',
  insight: { id: 'ins-1', rootCauseNarrative: 'Supplier A was late.' },
};

describe('submitCauseFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireSession.mockResolvedValue({
      user: { id: 'u1', organizationId: 'org-1', roleName: 'Viewer' },
    });
    db.issue.findUnique.mockResolvedValue(issue);
    db.feedback.findUnique.mockResolvedValue(null);
    db.$transaction.mockResolvedValue([]);
  });

  it('saves a Viewer’s answer and note with an audit entry, and changes nothing else', async () => {
    const result = await submitCauseFeedback({
      issueId: 'i1',
      answer: 'Incorrect',
      note: ' Carrier cut-off ',
    });
    expect(result.ok).toBe(true);
    expect(db.feedback.upsert.mock.calls[0][0]).toMatchObject({
      where: { id: 'cause_ins-1_u1' },
      create: {
        organizationId: 'org-1',
        targetType: 'Insight',
        targetId: 'ins-1',
        type: 'Incorrect',
        comment: 'Carrier cut-off',
      },
    });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'issue.cause_feedback',
      entityId: 'i1',
      newValue: { answer: 'Incorrect', note: 'Carrier cut-off' },
    });
    expect(db.issue.update).not.toHaveBeenCalled();
    expect(db.insight.update).not.toHaveBeenCalled();
  });

  it('keeps the earlier answer in the audit entry, and drops the note for Looks right', async () => {
    db.feedback.findUnique.mockResolvedValue({
      type: 'Incorrect',
      comment: 'Carrier',
    });
    await submitCauseFeedback({ issueId: 'i1', answer: 'Helpful', note: 'x' });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      previousValue: { answer: 'Incorrect', note: 'Carrier' },
      newValue: { answer: 'Helpful', note: null },
    });
  });

  it('records nothing when the answer has not changed', async () => {
    db.feedback.findUnique.mockResolvedValue({
      type: 'Helpful',
      comment: null,
    });
    const result = await submitCauseFeedback({
      issueId: 'i1',
      answer: 'Helpful',
    });
    expect(result.ok).toBe(true);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('refuses another organization’s issue', async () => {
    db.issue.findUnique.mockResolvedValue({
      ...issue,
      organizationId: 'org-2',
    });
    expect(
      await submitCauseFeedback({ issueId: 'i1', answer: 'Helpful' }),
    ).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('refuses an unknown answer, and an issue with no likely cause', async () => {
    expect(
      await submitCauseFeedback({ issueId: 'i1', answer: 'NotHelpful' }),
    ).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    db.issue.findUnique.mockResolvedValue({
      ...issue,
      insight: { id: 'ins-1', rootCauseNarrative: null },
    });
    expect(
      await submitCauseFeedback({ issueId: 'i1', answer: 'Helpful' }),
    ).toMatchObject({ error: { code: 'NO_CAUSE' } });
  });

  it('says so when saving fails', async () => {
    db.$transaction.mockRejectedValue(new Error('down'));
    expect(
      await submitCauseFeedback({ issueId: 'i1', answer: 'Helpful' }),
    ).toMatchObject({ error: { code: 'UPDATE_FAILED' } });
  });
});
