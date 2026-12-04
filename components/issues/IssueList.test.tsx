import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { IssueList, type IssueListRow } from './IssueList';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

function setWideScreen(matches: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches }) as never;
}

const rows: IssueListRow[] = [
  {
    id: 'a',
    title: 'Stock-outs on 6 SKUs',
    severity: 'Critical',
    meta: 'Detected 24 Nov · Needs review',
    impact: '₦9.6m',
    href: '/issues/a',
    previewHref: '/issues?issue=a',
  },
  {
    id: 'b',
    title: 'Carrier scan gaps',
    severity: 'Low',
    meta: 'Not enough evidence · Needs review',
    impact: null,
    href: '/issues/b',
    previewHref: '/issues?issue=b',
  },
];

describe('IssueList', () => {
  afterEach(() => push.mockClear());

  it('ranks rows and links each to its own page', () => {
    render(<IssueList heading="By priority" rows={rows} selectedId="a" />);
    const first = screen.getByRole('link', { name: /Stock-outs/ });
    expect(first).toHaveAttribute('href', '/issues/a');
    expect(first).toHaveAttribute('aria-current', 'true');
    expect(first).toHaveTextContent('01');
    expect(screen.getByText('No impact estimate')).toBeInTheDocument();
  });

  it('opens the issue in the preview pane on wide screens', async () => {
    setWideScreen(true);
    render(<IssueList heading="By priority" rows={rows} selectedId="a" />);
    await userEvent.click(screen.getByRole('link', { name: /Carrier/ }));
    expect(push).toHaveBeenCalledWith('/issues?issue=b', { scroll: false });
  });

  it('leaves the link alone on phones', async () => {
    setWideScreen(false);
    render(<IssueList heading="By priority" rows={rows} selectedId={null} />);
    await userEvent.click(screen.getByRole('link', { name: /Carrier/ }));
    expect(push).not.toHaveBeenCalled();
  });
});
