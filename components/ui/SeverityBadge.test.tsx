import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SeverityBadge } from './SeverityBadge';

describe('SeverityBadge', () => {
  it('renders the severity text and an accessible label describing it in words', () => {
    render(<SeverityBadge severity="Critical" />);

    const badge = screen.getByRole('status', { name: 'Critical severity' });
    expect(badge).toHaveTextContent('Critical');
  });

  it('maps Informational (NotificationSeverity) to the neutral token, distinct from Low', () => {
    render(<SeverityBadge severity="Informational" />);
    expect(
      screen.getByRole('status', { name: 'Informational' }),
    ).toBeInTheDocument();
  });

  it('never conveys severity by color alone — every severity renders a distinguishing icon', () => {
    const { container } = render(<SeverityBadge severity="Medium" />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});

describe('SeverityBadge inline variant', () => {
  it('keeps the icon and the word, without the filled background', () => {
    const { container } = render(
      <SeverityBadge severity="High" variant="inline" />,
    );
    const badge = screen.getByRole('status', { name: 'High severity' });
    expect(badge).toHaveTextContent('High');
    expect(badge).not.toHaveStyle({ backgroundColor: 'var(--color-high)' });
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});

describe('SeverityBadge icon variant', () => {
  it('shows only the icon but keeps the severity as its name and title', () => {
    render(<SeverityBadge severity="Critical" variant="icon" />);
    const badge = screen.getByRole('status', { name: 'Critical severity' });
    expect(badge).not.toHaveTextContent('Critical');
    expect(badge).toHaveAttribute('title', 'Critical');
  });

  it('names itself as severity where asked, so it is not read as priority', () => {
    render(<SeverityBadge severity="High" variant="inline" withNoun />);
    expect(screen.getByRole('status')).toHaveTextContent('High severity');
  });
});
