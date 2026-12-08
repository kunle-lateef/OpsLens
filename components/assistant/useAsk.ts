'use client';

import { useState } from 'react';

import type { AssistantResponse, StoredAnswer } from '@/lib/assistant';

export type AskState =
  | { phase: 'idle' }
  | { phase: 'working'; question: string }
  | {
      phase: 'answered';
      question: string;
      askedAt: string;
      answer: StoredAnswer;
      interactionId: string | null;
    }
  | {
      phase: 'failed';
      question: string;
      message: string;
      /** Rate limits aren't retried; everything else offers Try again. */
      retry: boolean;
    };

const UNREACHABLE = 'We couldn’t reach the AI Assistant. Please try again.';

function timeNow() {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

/**
 * One question at a time against POST /api/assistant — shared by the Ask
 * page and the Ask panel on Issue Detail (which passes its issue's id).
 */
export function useAsk(issueId?: string) {
  const [state, setState] = useState<AskState>({ phase: 'idle' });

  async function ask(question: string) {
    setState({ phase: 'working', question });
    let body: AssistantResponse | null = null;
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(issueId ? { question, issueId } : { question }),
      });
      body = (await response
        .json()
        .catch(() => null)) as AssistantResponse | null;
    } catch {
      body = null;
    }

    if (!body) {
      setState({
        phase: 'failed',
        question,
        message: UNREACHABLE,
        retry: true,
      });
    } else if (!body.ok) {
      setState({
        phase: 'failed',
        question,
        message: body.error.message,
        retry: body.error.code !== 'RATE_LIMITED',
      });
    } else {
      setState({
        phase: 'answered',
        question,
        askedAt: timeNow(),
        answer: body.data.answer,
        interactionId: body.data.interactionId,
      });
    }
  }

  return { state, ask, busy: state.phase === 'working' };
}
