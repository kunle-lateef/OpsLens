import { describe, expect, it } from 'vitest';

import { describeCauseFeedback, isCauseAnswer } from '@/lib/cause-feedback';

describe('describeCauseFeedback', () => {
  it('says what someone answered', () => {
    expect(describeCauseFeedback(null, { answer: 'Incorrect' })).toBe(
      'said the likely cause is wrong',
    );
    expect(
      describeCauseFeedback({ answer: 'Incorrect' }, { answer: 'Helpful' }),
    ).toBe('said the likely cause looks right');
  });

  it('says when only the note changed', () => {
    const plain = { answer: 'Incorrect', note: null };
    const noted = { answer: 'Incorrect', note: 'Carrier' };
    expect(describeCauseFeedback(plain, noted)).toBe(
      'added a note on the likely cause',
    );
    expect(describeCauseFeedback(noted, { ...noted, note: 'Other' })).toBe(
      'edited their note on the likely cause',
    );
    expect(describeCauseFeedback(noted, plain)).toBe(
      'removed their note on the likely cause',
    );
  });

  it('copes with a value it does not know', () => {
    expect(isCauseAnswer('NotHelpful')).toBe(false);
    expect(describeCauseFeedback(null, null)).toBe(
      'gave feedback on the likely cause',
    );
  });
});
