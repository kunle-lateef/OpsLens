// Import allowance cycles (developer-approved): a cycle is one calendar
// month from Organization.billingCycleStart. Nothing runs on a schedule —
// the first import after a cycle ends starts the new one (see
// startNewCycleIfDue). Until then the stored usageCount belongs to the old
// cycle, so readers use usageFor() rather than the raw column.

import { db } from '@/lib/db';

/** `date` moved by whole calendar months in UTC, clamped to month end. */
/**
 * What an upload is told when the cycle's imports are used up. One copy, so
 * the example on Settings → Usage always matches the real refusal (UX audit
 * p4).
 */
export const QUOTA_MESSAGE =
  'This workspace has used all its imports for the current cycle.';

export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(date.getUTCDate(), lastDay),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

/** The cycle `now` falls in, anchored on the stored cycle start. */
export function usageCycle(
  billingCycleStart: Date,
  now: Date,
): { start: Date; end: Date } {
  let months = Math.max(
    0,
    (now.getUTCFullYear() - billingCycleStart.getUTCFullYear()) * 12 +
      (now.getUTCMonth() - billingCycleStart.getUTCMonth()),
  );
  // The month count can overshoot by one when `now` is earlier in its month.
  if (months > 0 && addMonths(billingCycleStart, months) > now) months -= 1;
  return {
    start: addMonths(billingCycleStart, months),
    end: addMonths(billingCycleStart, months + 1),
  };
}

export type Usage = {
  used: number;
  quota: number;
  start: Date;
  /** When the allowance resets. */
  end: Date;
};

/** This cycle's usage — 0 if the stored count is from a cycle that ended. */
export function usageFor(
  organization: {
    usageCount: number;
    usageQuota: number;
    billingCycleStart: Date;
  },
  now: Date,
): Usage {
  const cycle = usageCycle(organization.billingCycleStart, now);
  const stale =
    cycle.start.getTime() > organization.billingCycleStart.getTime();
  return {
    used: stale ? 0 : organization.usageCount,
    quota: organization.usageQuota,
    start: cycle.start,
    end: cycle.end,
  };
}

/**
 * Starts the new cycle if the stored one has ended: count back to 0 and
 * the start moved on. Guarded on the old start, so two imports racing past
 * the boundary reset it once. Returns this cycle's usage.
 */
export async function startNewCycleIfDue(
  organization: {
    id: string;
    usageCount: number;
    usageQuota: number;
    billingCycleStart: Date;
  },
  now: Date,
): Promise<Usage> {
  const usage = usageFor(organization, now);
  if (usage.start.getTime() > organization.billingCycleStart.getTime()) {
    await db.organization.updateMany({
      where: {
        id: organization.id,
        billingCycleStart: organization.billingCycleStart,
      },
      data: { usageCount: 0, billingCycleStart: usage.start },
    });
  }
  return usage;
}
