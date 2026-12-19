import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  RecommendationCard,
  type RecommendationData,
} from './RecommendationCard';
import { decideOnRecommendation } from '@/app/(dashboard)/issues/actions';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
}));

const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: (...args: unknown[]) => toastSuccess(...args) },
}));

vi.mock('@/app/(dashboard)/issues/actions', () => ({
  decideOnRecommendation: vi.fn(),
}));

const mockedDecide = vi.mocked(decideOnRecommendation);

const baseRecommendation: RecommendationData = {
  id: 'rec-1',
  title: 'Review Supplier A',
  description: 'Reach out to Supplier A about the slowdown.',
  expectedImpact: 'Fewer delayed deliveries',
  rationale: 'Delivery delays correlate with Supplier A.',
  confidence: 'Medium',
  status: 'Pending',
};

describe('RecommendationCard', () => {
  beforeEach(() => {
    refresh.mockClear();
    toastSuccess.mockClear();
    mockedDecide.mockReset();
  });

  it('shows all four decision actions while pending, and no status label', () => {
    render(<RecommendationCard recommendation={baseRecommendation} />);

    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modify' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
    expect(screen.queryByText('Pending your decision')).not.toBeInTheDocument();
  });

  it('renders an already-decided Accepted recommendation with no action buttons', () => {
    render(
      <RecommendationCard
        recommendation={{ ...baseRecommendation, status: 'Accepted' }}
      />,
    );

    expect(screen.getByText('Accepted')).toHaveClass('text-(--color-success)');
    expect(
      screen.queryByRole('button', { name: 'Accept' }),
    ).not.toBeInTheDocument();
  });

  it('renders an already-decided Dismissed recommendation with a struck-through label', () => {
    render(
      <RecommendationCard
        recommendation={{ ...baseRecommendation, status: 'Dismissed' }}
      />,
    );

    expect(screen.getByText('Dismissed')).toHaveClass('line-through');
  });

  it('accepting calls the server action with the recommendation id and decision, then toasts and refreshes on success', async () => {
    mockedDecide.mockResolvedValue({ ok: true, data: null });
    const user = userEvent.setup();
    render(<RecommendationCard recommendation={baseRecommendation} />);

    await user.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => {
      expect(mockedDecide).toHaveBeenCalledWith({
        recommendationId: 'rec-1',
        decision: 'Accepted',
      });
    });
    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledWith('Recommendation accepted');
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shows the server-returned error message and never toasts or refreshes when the decision fails', async () => {
    mockedDecide.mockResolvedValue({
      ok: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Viewers cannot decide on recommendations.',
      },
    });
    const user = userEvent.setup();
    render(<RecommendationCard recommendation={baseRecommendation} />);

    await user.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Viewers cannot decide on recommendations.',
    );
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('disables all four actions while a decision is in flight, and says which one is saving', async () => {
    let resolveDecision: (value: { ok: true; data: null }) => void = () => {};
    mockedDecide.mockReturnValue(
      new Promise((resolve) => {
        resolveDecision = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<RecommendationCard recommendation={baseRecommendation} />);

    await user.click(screen.getByRole('button', { name: 'Modify' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    });
    // Only the pressed button says it's working (UX audit r5).
    const pressed = screen.getByRole('button', { name: 'Saving…' });
    expect(pressed).toBeDisabled();
    expect(pressed).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Accept' })).not.toHaveAttribute(
      'aria-busy',
    );
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeDisabled();

    resolveDecision({ ok: true, data: null });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Modify' })).not.toBeDisabled();
    });
  });
});

describe('RecommendationCard plain variant', () => {
  it('labels the block as the suggested next step and keeps all four decisions', () => {
    render(
      <RecommendationCard
        variant="plain"
        recommendation={baseRecommendation}
      />,
    );

    expect(
      screen.getByRole('region', { name: 'Suggested next step' }),
    ).toBeInTheDocument();
    for (const name of ['Accept', 'Modify', 'Reject', 'Dismiss']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/OpsLens doesn’t act on it/)).toBeInTheDocument();
  });
});

describe('RecommendationCard decision variant', () => {
  it('marks a pending step as not decided', () => {
    render(
      <RecommendationCard
        variant="decision"
        recommendation={baseRecommendation}
      />,
    );
    expect(
      screen.getByText('Suggested next step · not decided'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
  });

  it('shrinks a decided step to a record of who decided, with no actions', () => {
    render(
      <RecommendationCard
        variant="decision"
        recommendation={{ ...baseRecommendation, status: 'Accepted' }}
        decidedNote="Accepted by Funmi · today, 11:40"
      />,
    );
    expect(
      screen.getByText('Accepted by Funmi · today, 11:40'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Can’t be changed by a later analysis'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
