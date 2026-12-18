import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import {
  assignIssue,
  updateIssueStatus,
} from '@/app/(dashboard)/issues/actions';

import { OwnerMenu, StatusMenu } from './IssuePropertyMenus';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: { success: (...args: unknown[]) => toastSuccess(...args) },
}));
vi.mock('@/app/(dashboard)/issues/actions', () => ({
  assignIssue: vi.fn(),
  updateIssueStatus: vi.fn(),
}));

// Radix's popover stalls jsdom for ~45s per open (positioning), so these
// tests swap in a plain always-open stand-in. The menus' own logic is what's
// under test; the real popover is checked in the browser.
vi.mock('@/components/ui/Popover', () => ({
  Popover: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  PopoverTrigger: (props: React.ComponentProps<'button'>) => (
    <button type="button" {...props} />
  ),
  PopoverContent: ({ children }: { children: React.ReactNode }) => (
    <div role="dialog">{children}</div>
  ),
  PopoverClose: ({ children }: { children: React.ReactNode }) => children,
}));

const mockedAssign = vi.mocked(assignIssue);
const mockedStatus = vi.mocked(updateIssueStatus);

const members = [
  { id: 'u1', name: 'Funmi Okafor' },
  { id: 'u2', name: 'Tunde Bello' },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockedAssign.mockResolvedValue({ ok: true, data: null });
  mockedStatus.mockResolvedValue({ ok: true, data: null });
});

describe('OwnerMenu', () => {
  it('puts "Assign to me" first and saves the pick', async () => {
    render(
      <OwnerMenu
        issueId="i1"
        owner={null}
        members={members}
        currentUserId="u1"
        canEdit
      />,
    );
    const menu = screen.getByRole('dialog');
    expect(menu.querySelector('button')).toHaveTextContent('Assign to me');
    fireEvent.click(screen.getByText('Assign to me'));
    await waitFor(() =>
      expect(mockedAssign).toHaveBeenCalledWith({
        issueId: 'i1',
        assigneeId: 'u1',
      }),
    );
    expect(toastSuccess).toHaveBeenCalledWith('Assigned to you');
    expect(refresh).toHaveBeenCalled();
  });

  it('marks the current owner and offers Unassigned', async () => {
    render(
      <OwnerMenu
        issueId="i1"
        owner={{ id: 'u2', name: 'Tunde Bello' }}
        members={members}
        currentUserId="u1"
        canEdit
      />,
    );
    expect(
      screen.getByRole('dialog').querySelector('button[disabled]'),
    ).toHaveTextContent('Tunde Bello');
    fireEvent.click(screen.getByText('Unassigned'));
    await waitFor(() =>
      expect(mockedAssign).toHaveBeenCalledWith({
        issueId: 'i1',
        assigneeId: null,
      }),
    );
  });

  it('is plain text for people who can’t change it', () => {
    render(
      <OwnerMenu
        issueId="i1"
        owner={null}
        members={members}
        currentUserId="u1"
        canEdit={false}
      />,
    );
    expect(document.querySelector('button')).toBeNull();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
  });

  it('shows the server’s error', async () => {
    mockedAssign.mockResolvedValue({
      ok: false,
      error: {
        code: 'INVALID_INPUT',
        message: 'That person can’t be given issues.',
      },
    } as never);
    render(
      <OwnerMenu
        issueId="i1"
        owner={null}
        members={members}
        currentUserId="u1"
        canEdit
      />,
    );
    fireEvent.click(screen.getByText('Tunde Bello'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That person can’t be given issues.',
    );
  });
});

describe('StatusMenu', () => {
  it('offers the open moves other than the current one', async () => {
    render(<StatusMenu issueId="i1" status="Detected" canEdit />);
    fireEvent.click(screen.getByText('In progress'));
    await waitFor(() =>
      expect(mockedStatus).toHaveBeenCalledWith({
        issueId: 'i1',
        status: 'InProgress',
      }),
    );
  });

  it('is plain text once the issue is closed', () => {
    render(<StatusMenu issueId="i1" status="Resolved" canEdit />);
    expect(document.querySelector('button')).toBeNull();
    expect(screen.getByText('Resolved')).toBeInTheDocument();
  });
});
