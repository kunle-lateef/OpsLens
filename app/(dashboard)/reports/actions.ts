'use server';

import { revalidatePath } from 'next/cache';
import { RoleName } from '@prisma/client';
import { requireSession, hasMinimumRole } from '@/lib/authz';
import { rateLimit } from '@/lib/rate-limit';
import { generateWeeklyReport } from '@/lib/intelligence/generate-weekly-report';
import { track } from '@/lib/analytics';
import { ok, err, type ActionResult } from '@/lib/result';
import { parseWeekParam } from '@/lib/brief-window';
import { db } from '@/lib/db';

/**
 * `week` is "YYYY-MM-DD", the last day of an earlier, finished week to
 * report on; omitted, the report covers the last 7 days. It's checked
 * here, never trusted from the client.
 */
export async function generateReport(
  week?: string,
): Promise<ActionResult<{ reportId: string }>> {
  const session = await requireSession();
  const organizationId = session.user.organizationId;

  if (!hasMinimumRole(session.user.roleName, RoleName.Analyst)) {
    return err('FORBIDDEN', 'Viewers cannot generate reports.');
  }

  // Rate-limited like any other action that triggers a new AI generation
  // run — see security.md's Rate Limiting section.
  const limit = await rateLimit(`report:${organizationId}`, 5, 60_000);
  if (!limit.allowed) {
    return err(
      'RATE_LIMITED',
      'Please wait a moment before generating another report.',
    );
  }

  let period: { start: Date; end: Date } | undefined;
  if (week !== undefined) {
    const organization = await db.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const window = parseWeekParam(
      typeof week === 'string' ? week : undefined,
      new Date(),
      organization?.timezone ?? 'UTC',
    );
    if (!window) {
      return err('INVALID_INPUT', 'That week can’t be reported on.');
    }
    period = { start: window.start, end: window.end };
  }

  try {
    const reportId = await generateWeeklyReport(
      organizationId,
      session.user.id,
      period,
    );
    track('report_generated', { organizationId, reportId });
    revalidatePath('/reports');
    return ok({ reportId });
  } catch {
    return err(
      'GENERATION_FAILED',
      "We couldn't generate a report from the available data. Try again once more data has come in.",
    );
  }
}
