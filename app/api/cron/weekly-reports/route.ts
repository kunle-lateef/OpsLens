import { createHash, timingSafeEqual } from 'node:crypto';

import { start } from 'workflow/api';

import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { startDueWeeklyReports } from '@/lib/weekly-report-schedule';
import { weeklyReportWorkflow } from '@/lib/workflows';

// Called once a day by the cron in vercel.json. No session: Vercel sends
// CRON_SECRET as a bearer token, and without that secret set every call is
// refused. No rate limit either — each workspace's week is claimed once in
// the database, so repeat calls start nothing.

const digest = (value: string) => createHash('sha256').update(value).digest();

function isAuthorized(request: Request): boolean {
  if (!env.CRON_SECRET) return false;
  const header = request.headers.get('authorization') ?? '';
  return timingSafeEqual(digest(header), digest(`Bearer ${env.CRON_SECRET}`));
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json(
      {
        ok: false,
        error: { code: 'UNAUTHENTICATED', message: 'Not allowed.' },
      },
      { status: 401 },
    );
  }

  try {
    const summary = await startDueWeeklyReports(
      new Date(),
      (organizationId, periodStart, periodEnd) =>
        start(weeklyReportWorkflow, [organizationId, periodStart, periodEnd]),
    );
    logger.info('weekly_report.schedule_ran', summary);
    return Response.json({ ok: true, data: summary });
  } catch (error) {
    logger.error('weekly_report.schedule_crashed', { error: String(error) });
    return Response.json(
      {
        ok: false,
        error: {
          code: 'SCHEDULE_FAILED',
          message: 'The weekly reports could not be started.',
        },
      },
      { status: 500 },
    );
  }
}
