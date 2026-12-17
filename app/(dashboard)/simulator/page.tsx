import Link from 'next/link';

import { ScenarioSimulator } from '@/components/simulator/ScenarioSimulator';
import { SimulatorRail } from '@/components/simulator/SimulatorRail';
import { EmptyState } from '@/components/ui/EmptyState';
import { buttonVariants } from '@/components/ui/Button';
import { SlidersHorizontal } from '@/components/ui/icons';
import { getSession } from '@/lib/auth';
import {
  calculateHealthScore,
  getHealthScoreInputs,
  HEALTH_SCORE_ALGORITHM_VERSION,
  MIN_SCORED_COMPONENTS,
} from '@/lib/health-score';

// Scenario Simulator — foundation only, per AGENTS.md's Should-Have scope
// (Figma "Simulator — What-if", 95:393). The page reads the real last-30-
// days inputs; ScenarioSimulator reruns the same pure, versioned
// calculateHealthScore on the changed input, so every estimate is what that
// formula gives, never a made-up prediction.
export default async function SimulatorPage() {
  const session = await getSession();
  const inputs = await getHealthScoreInputs(session!.user.organizationId);
  const observed = calculateHealthScore(inputs);

  return (
    <div className="flex flex-col gap-(--space-10) xl:flex-row xl:items-start xl:gap-(--space-16)">
      <div className="min-w-0 flex-1 xl:max-w-3xl">
        {inputs.delivery.totalDeliveries === 0 ? (
          <EmptyState
            icon={SlidersHorizontal}
            title="No deliveries in the last 30 days"
            description="The simulator changes delayed deliveries, so it needs delivery records to work from. Import deliveries to try it."
            action={
              <Link href="/data" className={buttonVariants({ size: 'sm' })}>
                Import data
              </Link>
            }
          />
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
