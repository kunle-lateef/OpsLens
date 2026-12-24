import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  CRON_SECRET: undefined as string | undefined,
}));
const startDueWeeklyReports = vi.hoisted(() => vi.fn());
vi.mock('@/lib/env', () => ({ env }));
vi.mock('@/lib/weekly-report-schedule', () => ({ startDueWeeklyReports }));
vi.mock('@/lib/workflows', () => ({ weeklyReportWorkflow: vi.fn() }));
vi.mock('workflow/api', () => ({ start: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn() },
}));

const { GET } = await import('./route');

const call = (authorization?: string) =>
  GET(
    new Request('http://localhost/api/cron/weekly-reports', {
      headers: authorization ? { authorization } : {},
    }),
  );

describe('GET /api/cron/weekly-reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    env.CRON_SECRET = 'test-only-secret-value';
    startDueWeeklyReports.mockResolvedValue({
      started: 1,
      skipped: 0,
      failed: 0,
    });
  });

  it('runs for the right secret', async () => {
    const response = await call('Bearer test-only-secret-value');
    expect(response.status).toBe(200);
    expect(startDueWeeklyReports).toHaveBeenCalledOnce();
  });

  it('refuses a wrong or missing secret', async () => {
    expect((await call('Bearer nope')).status).toBe(401);
    expect((await call()).status).toBe(401);
    expect(startDueWeeklyReports).not.toHaveBeenCalled();
  });

  it('refuses everything while no secret is set', async () => {
    env.CRON_SECRET = undefined;
    expect((await call('Bearer undefined')).status).toBe(401);
    expect((await call('Bearer ')).status).toBe(401);
  });

  it('hides the reason when the run fails', async () => {
    startDueWeeklyReports.mockRejectedValue(new Error('db password wrong'));
    const response = await call('Bearer test-only-secret-value');
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('password');
  });
});
