import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

let pathname = '/settings';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next-auth/react', () => ({ signOut: vi.fn() }));

const { SettingsIndex } = await import('./SettingsIndex');
const { SettingsNav } = await import('./SettingsNav');

describe('SettingsIndex', () => {
  it('lists each section with its summary, then Sign out', () => {
    render(
      <SettingsIndex
        signedInAs="Funmi · Owner"
        sections={[
          { label: 'Members', href: '/settings/members', summary: '3 members' },
        ]}
      />,
    );
    expect(
      screen.getByRole('link', { name: /Members\s*3 members/ }),
    ).toHaveAttribute('href', '/settings/members');
    expect(
      screen.getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Signed in as Funmi · Owner')).toBeInTheDocument();
  });
});

describe('SettingsNav', () => {
  it('treats /settings as Workspace and shows no back link there', () => {
    pathname = '/settings';
    render(<SettingsNav />);
    expect(screen.getByRole('link', { name: 'Workspace' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      screen.queryByRole('link', { name: 'Settings' }),
    ).not.toBeInTheDocument();
  });

  it('links a section page back to the list on phones', () => {
    pathname = '/settings/usage';
    render(<SettingsNav />);
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.getByRole('link', { name: 'Usage' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
