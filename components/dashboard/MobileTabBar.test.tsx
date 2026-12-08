import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

let pathname = '/overview';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next-auth/react', () => ({ signOut: vi.fn() }));

const { MobileTabBar, MORE_ITEMS } = await import('./MobileTabBar');

function renderBar(path: string) {
  pathname = path;
  return render(
    <MobileTabBar
      organizationName="Oja Home"
      roleName="Owner"
      userName="Funmi"
    />,
  );
}

describe('MobileTabBar', () => {
  it('shows Brief, Issues, Ask and More', () => {
    renderBar('/overview');
    const nav = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(nav).getByRole('link', { name: 'Brief' })).toHaveAttribute(
      'href',
      '/overview',
    );
    expect(within(nav).getByRole('link', { name: 'Issues' })).toHaveAttribute(
      'href',
      '/issues',
    );
    expect(within(nav).getByRole('link', { name: 'Ask' })).toHaveAttribute(
      'href',
      '/assistant',
    );
    expect(
      within(nav).getByRole('button', { name: 'More' }),
    ).toBeInTheDocument();
  });

  it('marks the tab for the current page, including its sub-pages', () => {
    renderBar('/issues/abc');
    expect(screen.getByRole('link', { name: 'Issues' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Brief' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('puts every page without a tab in More, so none is unreachable', async () => {
    expect(MORE_ITEMS.map((item) => item.label)).toEqual(
      expect.arrayContaining([
        'Timeline',
        'Departments',
        'Reports',
        'Simulator',
        'Data',
        'Settings',
      ]),
    );

    renderBar('/settings/members');
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'Oja Home' });
    expect(
      within(sheet).getByRole('link', { name: 'Settings' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(sheet).getByRole('link', { name: 'Timeline' }),
    ).toHaveAttribute('href', '/timeline');
    expect(
      within(sheet).getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument();
  });
});
