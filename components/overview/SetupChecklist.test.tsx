import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { setupSteps } from '@/lib/setup-checklist';

import { SetupChecklist } from './SetupChecklist';

const steps = setupSteps(
  {
    hasDeliveries: true,
    hasOrders: false,
    hasFinishedImport: true,
    hasDecision: false,
    pendingIssueId: null,
    hasTeammate: false,
  },
  { canUpload: true, canInvite: false },
);

describe('SetupChecklist', () => {
  it('shows progress, ticks done steps and offers the next actions', () => {
    render(<SetupChecklist organizationId="org-1" steps={steps} />);
    expect(screen.getByText('2 of 5 done')).toBeInTheDocument();
    expect(screen.getByText('Upload deliveries')).toHaveClass('line-through');
    expect(screen.getByRole('link', { name: 'Upload orders' })).toHaveAttribute(
      'href',
      '/data/new',
    );
    expect(screen.getByText('None waiting yet')).toBeInTheDocument();
    expect(screen.getByText('An admin can do this')).toBeInTheDocument();
  });

  it('hides itself in this browser for this workspace', () => {
    render(<SetupChecklist organizationId="org-1" steps={steps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide for now' }));
    expect(document.cookie).toContain('opslens-setup-hidden-org-1=1');
    expect(refresh).toHaveBeenCalled();
  });
});
