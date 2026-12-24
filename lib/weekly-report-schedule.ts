import { db } from '@/lib/db';
import {
  lastFinishedWeek,
  previousWindow,
  startOfDayInZone,
  type BriefWindow,
} from '@/lib/brief-window';
import { logger } from '@/lib/logger';
import { createNotification } from '@/lib/notifications';
import { formatReportPeriod } from '@/lib/reports';

// Automatic weekly reports: every Monday, for the Monday to Sunday before,
// in each workspace's own time zone. app/api/cron/weekly-reports runs this
// once a day; it works out what is due rather than trusting the time it was
// called, so a missed or repeated call does no harm.

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Days after a week ends in which its report may still be written. Covers
 * zones where it isn't Monday yet when the daily job runs, and one missed
 * run, without a late report turning up mid-week.
 */
const GRACE_DAYS = 3;
/**
 * Weeks end 7 days apart, so an end within this of the last one handled is
 * the same week, shifted because the workspace changed its time zone.
 */
const SAME_WEEK_MS = 3 * DAY_MS;

/** The finished week to report on now, or null if it's too late for it. */
export function dueWeek(now: Date, timeZone: string): BriefWindow | null {
  const week = lastFinishedWeek(now, timeZone);
  return now.getTime() - week.end.getTime() < GRACE_DAYS * DAY_MS ? week : null;
}

/** When the next automatic report comes, and the week it will cover. */
export function nextReport(
  now: Date,
  timeZone: string,
  handledThrough: Date | null,
): { on: Date; week: { start: Date; end: Date } } {
  const last = lastFinishedWeek(now, timeZone);
  const isMonday =
    startOfDayInZone(now, timeZone).getTime() === last.end.getTime();
  const handled =
    handledThrough !== null &&
    last.end.getTime() - handledThrough.getTime() < SAME_WEEK_MS;
  if (isMonday && !handled) return { on: last.end, week: last };
  // 8 days on is always inside the week after this Monday, even across a
  // daylight-saving change.
  const week = lastFinishedWeek(
    new Date(last.end.getTime() + 8 * DAY_MS),
    timeZone,
  );
  return { on: week.end, week };
}

type Period = { start: Date; end: Date };

/**
 * The weeks from `from` up to the last one handled that have no records and
 * no report, newest first: the ones the schedule skipped.
 */
export async function skippedWeeks(
  organizationId: string,
  timeZone: string,
  handledThrough: Date | null,
  reports: Period[],
  limit: number,
): Promise<Period[]> {
  if (!handledThrough || reports.length === 0) return [];
  const from = Math.min(...reports.map((r) => r.start.getTime()));

  const weeks: Period[] = [];
  let week: Period = lastFinishedWeek(handledThrough, timeZone);
  while (week.start.getTime() >= from && weeks.length < limit) {
    const { start, end } = week;
    if (!reports.some((r) => r.start < end && r.end > start)) weeks.push(week);
    week = previousWindow(week, timeZone);
  }

  const counts = await Promise.all(
    weeks.map((w) => countRecords(organizationId, w)),
  );
  return weeks.filter((_, index) => counts[index] === 0);
}

function countRecords(organizationId: string, { start, end }: Period) {
  return db.operationalEvent.count({
    where: { organizationId, timestamp: { gte: start, lt: end } },
  });
}

/** Starts writing one report. Injected so this file needs no Workflow SDK. */
export type StartReport = (
  organizationId: string,
  start: string,
  end: string,
) => Promise<unknown>;

export type ScheduleSummary = {
  started: number;
  skipped: number;
  failed: number;
};

/**
 * Starts a report for every workspace that has one due. A workspace's week
 * is claimed in the database first, so two overlapping calls can't both
 * write it. One workspace failing never stops the others.
 */
export async function startDueWeeklyReports(
  now: Date,
  startReport: StartReport,
): Promise<ScheduleSummary> {
  const summary: ScheduleSummary = { started: 0, skipped: 0, failed: 0 };
  const organizations = await db.organization.findMany({
    where: { weeklyReportEnabled: true },
    select: { id: true, timezone: true, weeklyReportThrough: true },
  });

  for (const { id, timezone, weeklyReportThrough } of organizations) {
    try {
      const week = dueWeek(now, timezone);
      if (!week) continue;

      const claimed = await db.organization.updateMany({
        where: {
          id,
          weeklyReportEnabled: true,
          OR: [
            { weeklyReportThrough: null },
            {
              weeklyReportThrough: {
                lte: new Date(week.end.getTime() - SAME_WEEK_MS),
              },
            },
          ],
        },
        data: { weeklyReportThrough: week.end },
      });
      if (claimed.count === 0) continue;

      try {
        if ((await countRecords(id, week)) > 0) {
          await startReport(
            id,
            week.start.toISOString(),
            week.end.toISOString(),
          );
          summary.started += 1;
          continue;
        }
        // Said once, when records stop: not again every Monday of a long
        // gap, and never to a workspace that hasn't imported anything yet.
        if ((await countRecords(id, previousWindow(week, timezone))) > 0) {
          await createNotification({
            organizationId: id,
            severity: 'Informational',
            message: `No weekly report for ${formatReportPeriod(week.start, week.end, timezone)}. No new records came in. Import your latest files to get the next one.`,
            linkUrl: '/data',
          });
        }
        summary.skipped += 1;
      } catch (error) {
        // Give the week back so tomorrow's run can try it again.
        await db.organization.updateMany({
          where: { id, weeklyReportThrough: week.end },
          data: { weeklyReportThrough },
        });
        throw error;
      }
    } catch (error) {
      summary.failed += 1;
      logger.error('weekly_report.schedule_failed', {
        organizationId: id,
        error: String(error),
      });
    }
  }
  return summary;
}

/** Tells the workspace how its automatic report went. */
export async function notifyWeeklyReport(
  organizationId: string,
  period: Period,
  reportId: string | null,
): Promise<void> {
  const { timezone } = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { timezone: true },
  });
  const label = formatReportPeriod(period.start, period.end, timezone);
  await createNotification(
    reportId
      ? {
          organizationId,
          severity: 'Informational',
          message: `Your weekly report is ready · ${label}`,
          linkUrl: `/reports/${reportId}`,
        }
      : {
          organizationId,
          severity: 'Medium',
          message: `The weekly report for ${label} couldn’t be written. OpsLens tried twice and saved nothing. Try again from Reports.`,
          linkUrl: '/reports',
        },
  );
}
