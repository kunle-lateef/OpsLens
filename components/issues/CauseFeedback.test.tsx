import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { submitCauseFeedback } from '@/app/(dashboard)/issues/actions';
import { CauseFeedback, type CauseFeedbackEntry } from './CauseFeedback';

vi.mock('@/app/(dashboard)/issues/actions', () => ({
  submitCauseFeedback: vi.fn(),
}));
const submit = vi.mocked(submitCauseFeedback);

const entry = (over: Partial<CauseFeedbackEntry>): CauseFeedbackEntry => ({
  id: 'f1',
  name: 'Ada',
  isYou: false,
  answer: 'Incorrect',
  note: null,
  when: 'today, 11:40',
  ...over,
});

describe('CauseFeedback', () => {
  beforeEach(() => {
    submit.mockReset();
    submit.mockResolvedValue({ ok: true, data: null });
  });

  it('saves on the first click', async () => {
    render(<CauseFeedback issueId="i1" entries={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Looks right' }));
    expect(submit).toHaveBeenCalledWith({
      issueId: 'i1',
      answer: 'Helpful',
      note: undefined,
    });
    expect(
      await screen.findByText('Thanks, noted. You can change your answer.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('offers a note after Wrong cause and sends it', async () => {
    const { rerender } = render(<CauseFeedback issueId="i1" entries={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Wrong cause' }));
    rerender(<CauseFeedback issueId="i1" entries={[entry({ isYou: true })]} />);
    await userEvent.type(
      await screen.findByLabelText(
        'What do you think the cause is? (optional)',
      ),
      'Carrier',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(submit).toHaveBeenLastCalledWith({
      issueId: 'i1',
      answer: 'Incorrect',
      note: 'Carrier',
    });
    expect(await screen.findByText('Note saved.')).toBeInTheDocument();
  });

  it('shows the team’s answers by name and marks your own', () => {
    render(
      <CauseFeedback
        issueId="i1"
        entries={[
          entry({ note: 'Carrier changed its cut-off.' }),
          entry({ id: 'f2', isYou: true, answer: 'Helpful' }),
        ]}
      />,
    );
    expect(
      screen.getByText('Ada said wrong cause · today, 11:40'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('“Carrier changed its cut-off.”'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Looks right' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('lets you edit your own note', async () => {
    render(
      <CauseFeedback
        issueId="i1"
        entries={[entry({ isYou: true, note: 'Carrier' })]}
      />,
    );
    expect(
      screen.getByText('You said wrong cause · today, 11:40'),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Edit your note' }),
    );
    expect(screen.getByRole('textbox')).toHaveValue('Carrier');
    expect(screen.getByRole('button', { name: 'Save note' })).toBeEnabled();
  });

  it('says when it could not save, and goes back to the saved answer', async () => {
    submit.mockResolvedValue({
      ok: false,
      error: { code: 'UPDATE_FAILED', message: 'Please try again.' },
    });
    render(<CauseFeedback issueId="i1" entries={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Wrong cause' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please try again.',
    );
    expect(screen.getByRole('button', { name: 'Wrong cause' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
