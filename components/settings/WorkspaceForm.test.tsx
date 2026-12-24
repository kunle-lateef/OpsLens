import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const updateWorkspace = vi.hoisted(() => vi.fn());
vi.mock('@/app/(dashboard)/settings/actions', () => ({ updateWorkspace }));

import { WorkspaceForm } from './WorkspaceForm';

const workspace = {
  name: 'Oja Home',
  industry: 'E-commerce',
  timezone: 'Africa/Lagos',
  weeklyReportEnabled: true,
};

describe('WorkspaceForm weekly report switch', () => {
  beforeEach(() => {
    updateWorkspace.mockReset();
    updateWorkspace.mockResolvedValue({ ok: true, data: null });
  });

  it('saves only when asked', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceForm
        workspace={workspace}
        timeZones={['Africa/Lagos']}
        canEdit
      />,
    );
    const toggle = screen.getByRole('switch', { name: 'Weekly report' });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(updateWorkspace).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(updateWorkspace).toHaveBeenCalledWith({
      ...workspace,
      weeklyReportEnabled: false,
    });
  });

  it('can’t be changed by other roles', () => {
    render(
      <WorkspaceForm
        workspace={workspace}
        timeZones={['Africa/Lagos']}
        canEdit={false}
      />,
    );
    expect(
      screen.getByRole('switch', { name: 'Weekly report' }),
    ).toBeDisabled();
  });
});
