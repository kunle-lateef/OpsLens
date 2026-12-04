import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import type { HealthScoreInputs } from '@/lib/health-score';

import { ScenarioSimulator } from './ScenarioSimulator';
import { SimulatorRail } from './SimulatorRail';

const inputs: HealthScoreInputs = {
  delivery: { totalDeliveries: 2184, delayedDeliveries: 699 },
  inventory: { totalInventoryItems: 40, lowStockEvents: 2 },
  customer: { totalOrders: 1000, complaints: 50 },
  financial: { totalInvoicedAmount: 1000, overdueAmount: 300 },
  incident: { totalEvents: 100, highSeverityEvents: 4 },
};

function renderSimulator() {
  render(
    <ScenarioSimulator
      inputs={inputs}
      observedHealth={79}
      formulaVersion={1}
    />,
  );
}

describe('ScenarioSimulator', () => {
  it('shows what was observed', () => {
    renderSimulator();
    expect(screen.getByText('699 of 2,184')).toBeInTheDocument();
    expect(
      screen.getByText(/deliveries were delayed \(32%\) · health 79/),
    ).toBeInTheDocument();
  });

  it('highlights the chosen cut and follows the slider', () => {
    renderSimulator();
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuetext', 'Cut delays by 25%');
    expect(screen.getByText(/about 175 fewer/)).toBeInTheDocument();

    let chosen = screen
      .getAllByRole('row')
      .find((row) => row.getAttribute('aria-current') === 'true')!;
    expect(within(chosen).getByRole('rowheader')).toHaveTextContent('25%');
    expect(
      within(chosen)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['524', '76', '80']);

    fireEvent.change(slider, { target: { value: '35' } });
    chosen = screen
      .getAllByRole('row')
      .find((row) => row.getAttribute('aria-current') === 'true')!;
    expect(within(chosen).getByRole('rowheader')).toHaveTextContent('35%');
    // The fixed rows stay, so the user still sees the shape.
    expect(screen.getAllByRole('row')).toHaveLength(7);
  });

  it('says how far delivery alone can take health', () => {
    renderSimulator();
    expect(
      screen.getByText(/health tops out at 85 — the other 4 parts/),
    ).toBeInTheDocument();
  });
});

describe('SimulatorRail', () => {
  it('marks the one working lever and links to how the score works', () => {
    render(<SimulatorRail formulaVersion={1} hasDeliveries />);
    expect(screen.getByText('Changing')).toBeInTheDocument();
    expect(screen.getAllByText('Not modelled yet')).toHaveLength(4);
    expect(
      screen.getByRole('link', { name: 'About the Health Score' }),
    ).toHaveAttribute('href', '/overview#health-title');
  });
});
