import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';

describe('Button', () => {
  it('renders its children and forwards a click handler', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    const button = screen.getByRole('button', { name: 'Save' });
    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('merges a custom className with the variant classes instead of overwriting them', () => {
    render(<Button className="custom-class">Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });

    expect(button.className).toContain('custom-class');
    expect(button.className).toContain('bg-(--color-brand-solid)');
  });

  it('disables the button and does not fire onClick when disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();

    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Button working state (UX audit r5)', () => {
  it('disables itself, says what it is doing and reports busy', () => {
    render(
      <Button pending pendingLabel="Accepting…">
        Accept
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Accepting…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('keeps its plain label and stays usable when not pending', () => {
    render(
      <Button pending={false} pendingLabel="Accepting…">
        Accept
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Accept' });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy');
  });
});
