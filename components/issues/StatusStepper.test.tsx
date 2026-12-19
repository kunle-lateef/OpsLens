import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusStepper } from './StatusStepper';

describe('StatusStepper', () => {
  it('renders Dismissed as a terminal branch with strikethrough, not a step on the line', () => {
    render(<StatusStepper status="Dismissed" />);

    expect(screen.getByText('Dismissed')).toHaveClass('line-through');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('marks only the current step with aria-current, not steps before or after it', () => {
    render(<StatusStepper status="Acknowledged" />);

    expect(screen.getByText('Acknowledged').closest('span')).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(screen.getByText('InProgress').closest('span')).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getByText('Detected').closest('span')).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('renders all five non-terminal steps in order', () => {
    render(<StatusStepper status="Detected" />);

    const list = screen.getByRole('list', { name: 'Issue status' });
    expect(list).toHaveTextContent('Detected');
    expect(list).toHaveTextContent('Reviewed');
    expect(list).toHaveTextContent('Acknowledged');
    expect(list).toHaveTextContent('InProgress');
    expect(list).toHaveTextContent('Resolved');
  });
});

describe('StatusStepper detailed', () => {
  const steps = [
    {
      status: 'Detected',
      label: 'Detected',
      shortLabel: 'Detected',
      state: 'done',
      detail: 'Mon 23 Nov · OpsLens',
    },
    {
      status: 'Reviewed',
      label: 'Reviewed',
      shortLabel: 'Reviewed',
      state: 'skipped',
      detail: null,
    },
    {
      status: 'Acknowledged',
      label: 'Acknowledged',
      shortLabel: 'Ackn’d',
      state: 'done',
      detail: 'Mon 23 Nov · Funmi',
    },
    {
      status: 'InProgress',
      label: 'In progress',
      shortLabel: 'In progress',
      state: 'current',
      detail: 'today, 11:42 · Tunde',
    },
    {
      status: 'Resolved',
      label: 'Resolved',
      shortLabel: 'Resolved',
      state: 'upcoming',
      detail: null,
    },
  ] as const;

  it('says who moved each step and marks only the current one', () => {
    render(<StatusStepper status="InProgress" steps={[...steps]} />);
    const items = screen.getAllByRole('listitem');
    expect(items[3]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).not.toHaveAttribute('aria-current');
    expect(items[3]).toHaveTextContent('today, 11:42 · Tunde');
  });

  it('labels the current step Now and says a moved-back step was reached earlier', () => {
    const reopened = [
      ...steps.slice(0, 3),
      { ...steps[3], state: 'current' as const },
      {
        ...steps[4],
        state: 'earlier' as const,
        detail: 'Earlier · Tue 16:05 · Tunde',
      },
    ];
    render(<StatusStepper status="InProgress" steps={reopened} />);
    const items = screen.getAllByRole('listitem');
    expect(items[3]).toHaveTextContent('Now');
    expect(items[4]).toHaveTextContent('reached earlier, then moved back');
    expect(items[4]).toHaveTextContent('Earlier · Tue 16:05 · Tunde');
    expect(items[4]).not.toHaveAttribute('aria-current');
  });

  it('never presents a skipped step as done', () => {
    render(<StatusStepper status="InProgress" steps={[...steps]} />);
    const reviewed = screen.getAllByRole('listitem')[1];
    expect(reviewed).toHaveTextContent('skipped');
    expect(reviewed).not.toHaveTextContent(', done');
  });
});
