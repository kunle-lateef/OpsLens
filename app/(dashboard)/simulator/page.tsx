import Link from 'next/link';

import { ScenarioSimulator } from '@/components/simulator/ScenarioSimulator';
import { SimulatorRail } from '@/components/simulator/SimulatorRail';
import { EmptyState } from '@/components/ui/EmptyState';
import { buttonVariants } from '@/components/ui/Button';
import { SlidersHorizontal } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import { formatWhen } from '@/lib/brief-format';
import { parseWeekParam, weekEndingOn, weekParam } from '@/lib/brief-window';
import { getDataThroughByType } from '@/lib/data-through-data';
import { db } from '@/lib/db';
import {
  calculateHealthScore,
  getHealthScoreInputs,
  HEALTH_SCORE_ALGORITHM_VERSION,
  MIN_SCORED_COMPONENTS,
} from '@/lib/health-score';

const WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const noteClass =
  'flex flex-wrap items-center gap-x-(--space-3) gap-y-(--space-1) rounded-(--radius-md) bg-(--color-surface-elevated) px-(--space-3) py-(--space-2) text-(--color-text-secondary) [font:var(--font-caption)]';
const noteLinkClass =
  'rounded-(--radius-sm) text-(--color-brand-accent) [font:var(--font-label-md)] hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-ring) focus-visible:outline-none';

// Scenario Simulator — foundation only, per AGENTS.md's Should-Have scope
// (Figma "Simulator — What-if", 95:393). The page reads the real last-30-
// days inputs; ScenarioSimulator reruns the same pure, versioned
// calculateHealthScore on the changed input, so every estimate is what that
// formula gives, never a made-up prediction.
//
// ?through=YYYY-MM-DD ends the 30 days on that day instead of now (UX audit
// d4, Figma 349:4424 / 349:4663), the same rule Departments uses, so a
// workspace whose deliveries stopped a while ago can still try it.
export default async function SimulatorPage({
  searchParams,
}: {
  searchParams: Promise<{ through?: string | string[] }>;
}) {
  const session = await getSession();
  const organizationId = session!.user.organizationId;
  const params = await searchParams;
  const now = new Date();

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { timezone: true },
  });
  const timeZone = organization?.timezone ?? 'UTC';
  const throughParam = Array.isArray(params.through)
    ? params.through[0]
    : params.through;
  const throughWindow = parseWeekParam(throughParam, now, timeZone);

  const [inputs, throughByType] = await Promise.all([
    getHealthScoreInputs(organizationId, throughWindow?.end),
    getDataThroughByType(organizationId, now),
  ]);
  const observed = calculateHealthScore(inputs);

  // The newest delivery, when it's older than the 30 days just counted.
  const deliveriesThrough = throughByType.deliveries ?? null;
  const quiet =
    !throughWindow &&
    deliveriesThrough !== null &&
    deliveriesThrough < new Date(now.getTime() - WINDOW_DAYS * DAY_MS)
      ? deliveriesThrough
      : null;
  const lastDay = throughWindow
    ? formatWhen(now, new Date(throughWindow.end.getTime() - 1), timeZone)
    : null;

  return (
    <div className="flex flex-col gap-(--space-10) xl:flex-row xl:items-start xl:gap-(--space-16)">
      <div className="flex min-w-0 flex-1 flex-col gap-(--space-6) xl:max-w-3xl">
        {throughWindow && (
          <p className={noteClass}>
            Showing the {WINDOW_DAYS} days up to the newest deliveries. Health
            here is for those days, not today&rsquo;s score.
            <Link href="/simulator" scroll={false} className={noteLinkClass}>
              Back to the last {WINDOW_DAYS} days
            </Link>
          </p>
        )}

        {inputs.delivery.totalDeliveries === 0 ? (
          quiet ? (
            <EmptyState
              icon={SlidersHorizontal}
              title={`No deliveries in the last ${WINDOW_DAYS} days`}
              description={`Deliveries run through ${formatWhen(now, quiet, timeZone)}. You can try the simulator on the ${WINDOW_DAYS} days up to then.`}
              action={
                <div className="flex flex-wrap justify-center gap-(--space-2)">
                  <Link
                    href={`/simulator?through=${weekParam(weekEndingOn(quiet, timeZone), timeZone)}`}
                    scroll={false}
                    className={buttonVariants({ size: 'sm' })}
                  >
                    Show {WINDOW_DAYS} days to{' '}
                    {formatWhen(now, quiet, timeZone)}
                  </Link>
                  <Link
                    href="/data"
                    className={buttonVariants({
                      variant: 'secondary',
                      size: 'sm',
                    })}
                  >
                    Import newer data
                  </Link>
                </div>
              }
            />
          ) : (
            <EmptyState
              icon={SlidersHorizontal}
              title={
                lastDay
                  ? `No deliveries in the ${WINDOW_DAYS} days to ${lastDay}`
                  : `No deliveries in the last ${WINDOW_DAYS} days`
              }
              description="The simulator changes delayed deliveries, so it needs delivery records to work from. Import deliveries to try it."
              action={
                <Link href="/data" className={buttonVariants({ size: 'sm' })}>
                  Import data
                </Link>
              }
            />
          )
        ) : observed.overall === null ? (
          // Cutting delays never adds a part with data, so with too few parts
          // every row would be blank. Say why rather than show an empty table.
          <EmptyState
            icon={SlidersHorizontal}
            title="Not enough data for a health score yet"
            description={`The simulator shows how health would change, and health needs data in ${MIN_SCORED_COMPONENTS} of its 5 areas. Import inventory, orders, invoices or complaints to try it.`}
            action={
              <Link href="/data" className={buttonVariants({ size: 'sm' })}>
                Import data
              </Link>
            }
          />
        ) : (
          <ScenarioSimulator
            inputs={inputs}
            observedHealth={observed.overall}
            formulaVersion={HEALTH_SCORE_ALGORITHM_VERSION}
            periodLabel={
              lastDay
                ? `${WINDOW_DAYS} days to ${lastDay}`
                : `last ${WINDOW_DAYS} days`
            }
          />
        )}
      </div>
      <div className="xl:w-(--space-80) xl:shrink-0 xl:pt-(--space-10)">
        <SimulatorRail
          formulaVersion={HEALTH_SCORE_ALGORITHM_VERSION}
          hasDeliveries={inputs.delivery.totalDeliveries > 0}
        />
      </div>
    </div>
  );
}
