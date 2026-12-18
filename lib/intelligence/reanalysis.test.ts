import { beforeEach, describe, expect, it, vi } from 'vitest';

// Non-negotiable 3 (AGENTS.md): a later analysis run must never overwrite a
// human decision. These pin the two guards that keep it so: an insight that
// already has an issue gets that issue back untouched, and only a new issue
// gets suggested next steps.

const mockDb = vi.hoisted(() => ({
  issue: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  insight: { findUniqueOrThrow: vi.fn() },
  recommendation: {
    createMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
}));
vi.mock('@/lib/db', () => ({ db: mockDb }));
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const pipeline = vi.hoisted(() => ({
  detectInsights: vi.fn(),
  explainRootCause: vi.fn(),
  generateRecommendations: vi.fn(),
  recomputeHealthScore: vi.fn(),
}));
vi.mock('@/lib/intelligence/detect-insights', () => ({
  detectInsights: pipeline.detectInsights,
}));
vi.mock('@/lib/intelligence/explain-root-cause', () => ({
  explainRootCause: pipeline.explainRootCause,
}));
vi.mock('@/lib/intelligence/generate-recommendations', () => ({
  generateRecommendations: pipeline.generateRecommendations,
}));
vi.mock('@/lib/health-score', () => ({
  recomputeHealthScore: pipeline.recomputeHealthScore,
}));

import { analyzeOrganization } from '@/lib/intelligence/analyze-organization';
import { createIssueFromInsight } from '@/lib/intelligence/create-issue-from-insight';

beforeEach(() => vi.clearAllMocks());

describe('analysing again', () => {
  it('returns the existing issue for an insight without changing it', async () => {
    mockDb.issue.findFirst.mockResolvedValue({ id: 'issue-1' });

    await expect(createIssueFromInsight('insight-1')).resolves.toEqual({
      issueId: 'issue-1',
      isNew: false,
    });
    expect(mockDb.issue.create).not.toHaveBeenCalled();
    expect(mockDb.issue.update).not.toHaveBeenCalled();
    expect(mockDb.recommendation.update).not.toHaveBeenCalled();
    expect(mockDb.recommendation.updateMany).not.toHaveBeenCalled();
  });

  it('adds no suggested next steps to an issue that already exists', async () => {
    pipeline.detectInsights.mockResolvedValue(['insight-1']);
    mockDb.issue.findFirst.mockResolvedValue({ id: 'issue-1' });

    await analyzeOrganization('org-1');

    expect(pipeline.generateRecommendations).not.toHaveBeenCalled();
    expect(mockDb.recommendation.createMany).not.toHaveBeenCalled();
    expect(pipeline.recomputeHealthScore).toHaveBeenCalledWith('org-1');
  });
});
