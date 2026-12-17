import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { decideOnRecommendation } from '@/app/(dashboard)/issues/actions';

import { MobileDecisionBar } from './MobileDecisionBar';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('@/app/(dashboard)/issues/actions', () => ({
  decideOnRecommendation: vi.fn(),
}));
const mockedDecide = vi.mocked(decideOnRecommendation);

beforeEach(() => vi.clearAllMocks());

describe('MobileDecisionBar', () => {
  it('names the suggestion it decides on', () => {
    render(
      <MobileDecisionBar
        recommendation={{ id: 'rec-1', title: 'Reroute via Apapa' }}
      />,
    );
    expect(
      screen.getByRole('region', { name: 'Decide on the suggested next step' }),
    ).toHaveTextContent('Suggested: Reroute via Apapa');
  });

  it('records the decision for that suggestion and refreshes', async () => {
    mockedDecide.mockResolvedValueOnce({ ok: true, data: null });
    render(
      <MobileDecisionBar recommendation={{ id: 'rec-1', title: 'Reroute' }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(mockedDecide).toHaveBeenCalledWith({
      recommendationId: 'rec-1',
      decision: 'Accepted',
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('shows the server’s refusal instead of pretending it worked', async () => {
    mockedDecide.mockResolvedValueOnce({
      ok: false,
      error: { code: 'ALREADY_DECIDED', message: 'This was already decided.' },
    });
    render(
      <MobileDecisionBar recommendation={{ id: 'rec-1', title: 'Reroute' }} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This was already decided.',
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
