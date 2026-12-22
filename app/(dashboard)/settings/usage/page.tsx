import { SettingsHeader } from '@/components/settings/SettingsHeader';
import { getSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { AlertTriangle } from '@/components/ui/icons';
import { QUOTA_MESSAGE, usageFor } from '@/lib/usage';

const PLAN_LABEL = { Free: 'Free plan', Paid: 'Paid plan' } as const;

// Usage (Figma 310:1782): imports used this cycle and what happens at the
// limit. Billing isn't live (AGENTS.md), so this only reports and explains.
export default async function UsageSettingsPage() {
  const session = await getSession();
  const organization = await db.organization.findUniqueOrThrow({
    where: { id: session!.user.organizationId },
    select: {
      planTier: true,
      usageCount: true,
      usageQuota: true,
      billingCycleStart: true,
      timezone: true,
    },
  });
  const usage = usageFor(organization, new Date());
  const percent =
    usage.quota > 0
      ? Math.min(100, Math.round((usage.used / usage.quota) * 100))
      : 100;
  const dayFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: organization.timezone,
  });
  const resetFormat = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: organization.timezone,
  });
  const atLimit = usage.used >= usage.quota;
  const noticeDay = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: organization.timezone,
  })
    .format(usage.end)
    .replace(',', '');

  return (
    <>
      <SettingsHeader
        title="Usage"
        subtitle="How many file imports this workspace has used this cycle."
      >
        <span className="rounded-full border border-(--color-border-subtle) px-(--space-3) py-(--space-1) text-(--color-text-secondary) [font:var(--font-label)]">
          {PLAN_LABEL[organization.planTier]}
        </span>
      </SettingsHeader>

      {atLimit && (
        // The real state, kept apart from the example below so the two can't
        // be confused (UX audit p4, Figma 365:2656).
        <div
          role="status"
          className="flex gap-(--space-3) rounded-(--radius-md) border border-l-3 border-(--color-border-subtle) border-l-(--color-medium) bg-(--color-surface-elevated) px-(--space-4) py-(--space-3)"
        >
          <AlertTriangle
            size={18}
            aria-hidden="true"
            className="mt-(--space-0-5) shrink-0 text-(--color-medium)"
          />
          <div className="flex flex-col gap-(--space-0-5)">
            <p className="text-(--color-text-primary) [font:var(--font-body-emphasis)]">
              You’ve used all {usage.quota} imports this cycle
            </p>
            <p className="text-(--color-text-secondary) [font:var(--font-body)]">
              New files are turned away until {noticeDay}. Everything already
              imported keeps working.
            </p>
          </div>
        </div>
      )}

      <section
        aria-labelledby="usage-heading"
        className="flex flex-col gap-(--space-3) rounded-(--radius-lg) border border-(--color-border-subtle) p-(--space-5)"
      >
        <h2 id="usage-heading" className="sr-only">
          Imports this cycle
        </h2>
        <p className="flex flex-wrap items-baseline gap-x-(--space-2) text-(--color-text-secondary) [font:var(--font-body)]">
          <span className="text-(--color-text-primary) [font:var(--font-display)]">
            {usage.used}
          </span>
          of {usage.quota} imports used this cycle
          <span className="ml-auto text-(--color-text-primary) tabular-nums! [font:var(--font-figure-label)]">
            {percent}%
          </span>
        </p>
        <div
          role="progressbar"
          aria-label="Imports used"
          aria-valuemin={0}
          aria-valuemax={usage.quota}
          aria-valuenow={usage.used}
          className="h-(--space-2) overflow-hidden rounded-full bg-(--color-surface-elevated)"
        >
          <div
            className={
              atLimit
                ? 'h-full bg-(--color-critical)'
                : 'h-full bg-(--color-brand-solid)'
            }
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="text-(--color-text-tertiary) [font:var(--font-caption)]">
          Cycle began {dayFormat.format(usage.start)} · resets{' '}
          {resetFormat.format(usage.end)}
        </p>
      </section>

      <section
        aria-labelledby="limit-heading"
        className="flex flex-col gap-(--space-2)"
      >
        <h2
          id="limit-heading"
          className="text-(--color-text-primary) [font:var(--font-h3)]"
        >
          If you reach {usage.quota}
        </h2>
        <p className="text-(--color-text-secondary) [font:var(--font-body)]">
          New files are turned away until the cycle resets. Everything already
          imported — issues, evidence, the health score and the assistant —
          keeps working.
        </p>
        {/* An example, not an alert: neutral and quoted (UX audit p4). */}
        <figure className="flex flex-col gap-(--space-1) rounded-(--radius-md) border border-(--color-border-subtle) px-(--space-3) py-(--space-2)">
          <figcaption className="text-(--color-text-tertiary) uppercase [font:var(--font-mono-label)]">
            What an upload would say
          </figcaption>
          <blockquote className="text-(--color-text-primary) [font:var(--font-body)]">
            “{QUOTA_MESSAGE}”
          </blockquote>
        </figure>
      </section>

      <section
        aria-labelledby="counts-heading"
        className="flex flex-col gap-(--space-3) rounded-(--radius-lg) border border-(--color-border-subtle) p-(--space-5)"
      >
        <h2
          id="counts-heading"
          className="text-(--color-text-primary) [font:var(--font-h3)]"
        >
          What counts as an import
        </h2>
        <ul className="flex list-disc flex-col gap-(--space-1-5) pl-(--space-5) text-(--color-text-secondary) [font:var(--font-body)]">
          <li>
            Each new CSV file you upload counts once, when the upload starts —
            including one that later fails.
          </li>
          <li>
            Uploading a file identical to one that already finished importing
            reuses that import and doesn’t count.
          </li>
          <li>
            Asking the AI Assistant doesn’t count. It’s limited to 20 questions
            a minute per person instead.
          </li>
        </ul>
      </section>
    </>
  );
}
